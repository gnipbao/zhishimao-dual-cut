#!/usr/bin/env python3
"""Local frame-based edit, audit, proof and delivery for a talking head with archive footage."""
from __future__ import annotations
import argparse, bisect, csv, hashlib, json, math, subprocess as sp, sys, time, wave
from pathlib import Path as P
from collections import defaultdict
from fractions import Fraction
from concurrent.futures import ThreadPoolExecutor

MODES={'cam','behind','split','full','film','frame','pair','record','grid'}
HOST={'cam','behind','split','pair','record'}
def require(ok,why):
    if not ok:raise ValueError(why)
def load(path):return P(path).read_text(encoding='utf-8')
def dump(path,val):P(path).write_text(json.dumps(val,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def digest(path):
    h=hashlib.sha256()
    with open(path,'rb') as f:
        for b in iter(lambda:f.read(1024*1024),b''):h.update(b)
    return h.hexdigest()
def path_in(root,value):
    require(isinstance(value,str) and value and not P(value).is_absolute(),'Use project-relative media paths')
    p=(root/value).resolve()
    require(p.is_relative_to(root) and p.is_file(),f'Missing or outside project: {value}')
    return p
def probe(path,decode=False):
    args=['ffprobe','-v','error','-select_streams','v:0']
    if decode:args+=['-count_frames']
    args+=['-show_entries','stream=width,height,pix_fmt,avg_frame_rate,r_frame_rate,nb_frames,nb_read_frames,duration,time_base:format=duration','-of','json',str(path)]
    d=json.loads(sp.check_output(args));require(d['streams'],f'No video: {path.name}')
    s=d['streams'][0];fps=float(Fraction(s.get('avg_frame_rate','0/1') if s.get('avg_frame_rate')!='0/0' else s['r_frame_rate']))
    n=s.get('nb_read_frames') or s.get('nb_frames')
    if n is None:
        if not decode:return probe(path,True)
        raise ValueError('Cannot count frames in '+str(path))
    return dict(w=s['width'],h=s['height'],fps=fps,n=int(n),pix=s['pix_fmt'])
def timing(seq,n,tag,contiguous=True):
    last=0
    for i,x in enumerate(seq):
        a=x['start'];b=x['end']
        require(type(a)==type(b)==int and 0<=a<b<=n and a>=last,f'{tag} {i}: invalid/overlapping frames {a}..{b}')
        if contiguous:require(a==last,f'{tag}: gap at frame {last}')
        last=b
    if contiguous:require(last==n,f'{tag}: no coverage after {last}')
def clock(f,fps):
    m=round(f*1000/fps)
    return f'{m//3600000:02d}:{m//60000%60:02d}:{m//1000%60:02d},{m%1000:03d}'
def subtitles(d,a=0,b=None):
    if b is None:b=d['frames']
    fps=d['fps'];out=[]
    for x in d['captions']:
        if x['start']>=b or x['end']<=a:continue
        lo=max(0,x['start']-a);hi=min(b,x['end'])-a
        out.append(f"{len(out)+1}\n{clock(lo,fps)} --> {clock(hi,fps)}\n{x['text']}")
    return '\n\n'.join(out)+'\n'
def intersect(seq,start,end):
    return [x for x in seq if x['start']<end and x['end']>start]
def analyze(d):
    fps=d['fps'];n=d['frames'];scenes=d['scenes'];tot=defaultdict(int);modes=defaultdict(int)
    seen=set();roles=defaultdict(int);last={};repeats=[];short=[];gap=0;longest=0;heads=[]
    for s in scenes:
        k=s.get('media');a=s['start'];b=s['end'];m=s['mode'];t=b-a
        modes[m]+=t;roles[s['role']]+=t
        if a<fps*6:heads.append(dict(at=round(a/fps,3),mode=m,role=s['role'],media=k))
        if k:
            tot['withAsset']+=t
            seen.add(k)
            if d['assets'][k]['kind']=='video':
                tot['videoSource']+=t
                origin=d['assets'][k].get('origin','unspecified')
                tot['video_'+origin]+=t
            if s.get('other'):seen.add(s['other'])
            if a-last.get(k,-1000*fps)<fps*8:repeats.append((k,a))
            last[k]=b
        if m in HOST:tot['host']+=t
        if m in ('behind','record'):tot['matted']+=t
        if m=='cam':
            gap+=t;longest=max(gap,longest)
        else:gap=0
        if s.get('dissolve',0)>6 and m in ('frame','full'):
            tot['riskyDissolves']=tot.get('riskyDissolves',0)+1
        if s['role'] in ('couple','wedding'):tot['together']+=t
        if t<.58*fps and m!='film':short.append(a)
    for k in ('host','matted','together','videoSource','withAsset'):tot[k]+=0
    lengths=sorted((s['end']-s['start'])/fps for s in scenes)
    return dict(seconds=round(n/fps,3),sceneCount=len(scenes),sourceCuts=sum(bool(x.get('src')) for x in d['cuts']),
        captionCount=len(d['captions']),medianSeconds=round((lengths[(len(lengths)-1)//2]+lengths[len(lengths)//2])*.5,3),
        uniquePhotos=sum(d['assets'][k]['kind']=='photo' for k in seen),uniqueClips=sum(d['assets'][k]['kind']=='video' for k in seen),
        secondsByMode={k:round(v/fps,3) for k,v in modes.items()},secondsByRole={k:round(v/fps,3) for k,v in roles.items()},
        secondsByFeature={k:round(v/fps,3) for k,v in tot.items()},opening=heads,shortScenes=short,
        nearbyReuse=repeats,plainCameraMaxSeconds=round(longest/fps,3),
        note='Feature durations overlap. Sources called video are not proof of subject movement. Check the picture, the rights and every source crop separately.')
def check(d,root,track='mix',deep=True):
    require(d.get('format')=='dual-cut/archive-1','Expected dual-cut/archive-1')
    n,fps=d['frames'],d['fps'];require(isinstance(fps,int) and 1<=fps<=60 and isinstance(n,int) and n>0,'Invalid clock')
    require((d['width'],d['height'])==(1080,1920),'Archive coordinates use 1080 by 1920')
    for name in ['scenes','cuts','captions']:timing(d[name],n,name,name!='captions')
    sources={};assets=d['assets'];masks=[];used=set()
    require(len({e['id'] for e in d['cuts']})==len(d['cuts']),'Duplicate cut id')
    for c in d['cuts']:
        if not c.get('src'):continue
        a=c.get('offset',0);b=a+c['end']-c['start']
        require(type(a)==int and 0<=a<b,'Invalid camera offsets')
        if 'sourceIn' in c:require(c['sourceOut']-c['sourceIn']==c['end']-c['start'],'Mismatched source duration')
        sources[c['src']]=max(b,sources.get(c['src'],0))
        if c.get('matte') and any(x['mode'] in ('behind','record') for x in intersect(d['scenes'],c['start'],c['end'])):
            masks.append((c['src'],c['matte']))
            sources[c['matte']]=max(b,sources.get(c['matte'],0))
    for i,s in enumerate(d['scenes']):
        m=s['mode'];msg=f"Scene {i+1} at {s['start']}"
        require(m in MODES and s.get('role'),msg+': require a valid mode and role')
        if m in HOST:
            for c in intersect(d['cuts'],s['start'],s['end']):
                require(c.get('src'),msg+': camera unavailable')
                if m in ('record','behind'):require(c.get('matte'),msg+': matching matte required')
        if m=='cam':continue
        if m=='grid':
            items=s.get('items') or []
            require(isinstance(items,list) and len(items)>=2,msg+': grid requires >=2 photo items')
            for k in items:
                require(k in assets and assets[k]['kind']=='photo',msg+': invalid grid photo '+str(k))
                used.add(k);path_in(root,assets[k]['file'])
            continue
        if m in ('frame','film'):
            h=s.get('height',1280);top=s.get('top',300)
            require(h>0 and top>=0 and h+top<=1920,msg+': invalid frame position')
        if m=='split':require(0<=s.get('top',1000)<1920,msg+': split outside frame')
        if m in ('record','behind'):
            require(0<=s.get('solid',665)<s.get('bottom',1150)<=1920,msg+': invalid fade area')
        if m=='record':require(s.get('song'),msg+': song required')
        if m=='pair':
            require(len(s.get('words',[]))==2 and 0<=s['lead1']<s['change']<=s['lead2']<s['end']-s['start'],msg+': check pair reveal times')
        for ref in (['media','other'] if m=='pair' else ['media']):
            k=s.get(ref);require(k in assets,msg+': missing media id '+str(k));a=assets[k];used.add(k)
            require(a['kind'] in ('video','photo') and a.get('source') and a.get('rights'),msg+': mark media kind, source and rights for '+k)
            if a.get('referenceCrop') or a.get('origin')=='reference':
                require(a.get('scope')=='project' and a.get('checked') is True,msg+': verify project permission and subtitle-free crop for '+k)
            if a['kind']=='video':
                require(m not in ('pair','record'),msg+': label/portrait must be a photograph')
                speed=s.get('speed',1.);start=s.get('in',0)
                require(type(start)==int and start>=0 and 0<speed<=8,msg+': invalid source clock')
                need=start+round((s['end']-s['start']-1)*speed)+1
                sources[a['file']]=max(need,sources.get(a['file'],0))
            path_in(root,a['file'])
        require(not s.get('dissolve') or s['dissolve']<s['end']-s['start'],msg+': dissolve exceeds shot')
        require(all(isinstance(v,(float,int)) and .85<=v<=4 for v in s.get('move',[1,1])) and len(s.get('move',[1,1]))==2,msg+': invalid zoom')
    for i,x in enumerate(d['captions']):
        require(bool(x['text'].strip()),f'Empty caption {i}')
        require(0<=x.get('y',1400)<=1760,f'Caption {i} outside title safe area')
        if x.get('style')=='track':
            for shot in intersect(d['scenes'],x['start'],x['end']):
                require(shot['mode']=='record' and shot['song'].replace('|',' ')==x['text'],f'Missing matching record title {i}')
    for name in sources:path_in(root,name)
    audio=path_in(root,d['audio'][track])
    with wave.open(str(audio),'rb') as f:
        require(f.getframerate()==48000 and f.getnchannels() in [1,2],'Expected a 48 kHz mono/stereo PCM WAV')
        require(abs(f.getnframes()-round(n*48000/fps))<=1,'Audio duration does not match the frame clock')
    if deep:
        def inspect(path):
            v=probe(path_in(root,path))
            require(v['n']>=sources[path],f"{path} needs {sources[path]} frames but has {v['n']}")
            require(abs(v['fps']-fps)<.0001,f'Conform {path} to {fps} fps')
            return path,v
        with ThreadPoolExecutor(max_workers=3) as ex:info=dict(ex.map(inspect,sources))
        for co,ma in masks:
            require(all(info[co][k]==info[ma][k] for k in ['n','w','h','fps']) and info[ma]['pix'].startswith('gray'),f'{ma}: matte length, format or size mismatch')
    return analyze(d)
def logs(d,out):
    with open(out/'scenes.tsv','w',encoding='utf-8',newline='') as f:
        w=csv.writer(f,delimiter='\t');w.writerow(['start','end','in','out','layout','role','asset','source','voice'])
        for s in d['scenes']:
            k=s.get('media','');a,b=s['start'],s['end']
            w.writerow([a,b,clock(a,d['fps']),clock(b,d['fps']),s['mode'],s['role'],k,d['assets'].get(k,{}).get('source',''), ' / '.join(x['text'] for x in intersect(d['captions'],a,b))])
def verify(p,n,w,fps):
    s=probe(p,True)
    require((s['w'],s['h'],s['n'])==(w,w*16//9,n) and abs(s['fps']-fps)<.001,'Rendered output dimensions, frame count or fps mismatch')
    v=json.loads(sp.check_output(['ffprobe','-v','error','-show_entries','stream=codec_name,codec_type,duration,sample_rate,start_time','-of','json',str(p)]))['streams']
    require(len(v)==2 and v[1]['codec_name']=='aac' and v[1]['sample_rate']=='48000' and abs(float(v[1]['duration'])-n/fps)<.03,'Unexpected audio stream')
    return dict(**s,audio=v[1],sha256=digest(p))
def render(d,root,out,a,b,width,track,burn,crf,preset):
    from archive_video import Director
    fps=d['fps'];n=b-a;h=width*16//9
    director=Director(d,root,width);movie=out/'final.mp4';wav=path_in(root,d['audio'][track])
    cmd=['ffmpeg','-nostdin','-v','error','-n','-f','rawvideo','-pixel_format','bgr24','-framerate',str(fps),'-video_size',f'{width}x{h}','-i','pipe:0','-ss',f'{a/fps:.9f}','-t',f'{n/fps:.9f}','-i',str(wav),'-map','0:v:0','-map','1:a:0','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setsar=1','-c:v','libx264','-x264-params','force-cfr=1','-preset',preset,'-crf',str(crf),'-threads','5','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-video_track_timescale',str(fps*1000),'-c:a','aac','-b:a','224k','-ar','48000','-movflags','+faststart','-map_metadata','-1',str(movie)]
    begin=time.monotonic()
    try:
        with sp.Popen(cmd,stdin=sp.PIPE) as enc:
            for f in range(a,b):
                img=director.render(f,subtitles=burn)
                require(img.shape==(h,width,3),'Output frame dimensions changed')
                enc.stdin.write(memoryview(img).cast('B'))
                if (f-a+1)%(fps*5)==0:
                    print(f'{f-a+1}/{n} · {(f-a+1)/(time.monotonic()-begin):.1f} fps',flush=True)
            enc.stdin.close()
            require(enc.wait()==0,'H.264/AAC encoding failed')
    finally:director.close()
    return verify(movie,n,width,fps)
def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('input',type=P,help='project directory or plan.json')
    p.add_argument('--out',type=P,required=True,help='new directory')
    p.add_argument('--range',nargs=2,type=int,metavar=('FIRST','PAST_LAST'))
    p.add_argument('--width',choices=[360,540,720,1080],default=1080,type=int)
    p.add_argument('--check',action='store_true',help='audit media and emit timing data without rendering')
    p.add_argument('--track',default='mix',choices=['mix','dialog','score','fx'])
    p.add_argument('--no-subs',action='store_true',help='omit generated speech captions, keep titles and scene graphics')
    p.add_argument('--crf',type=int,choices=range(12,29),default=17)
    p.add_argument('--preset',choices=['veryfast','fast','medium','slow'],default='fast')
    a=p.parse_args(argv);src=a.input.resolve();src=src/'plan.json' if src.is_dir() else src
    d=json.loads(load(src));out=a.out.resolve();require(not out.exists(),'Choose a new output directory')
    first,last=a.range or (0,d['frames']);require(0<=first<last<=d['frames'],'Invalid frame interval')
    report=check(d,src.parent,a.track,True)
    out.mkdir(exist_ok=False,parents=True)
    state=dict(status='checked',planSha256=digest(src),track=a.track,rangeFrames=[first,last],checks='sources, mattes, clock and editorial coverage',scope='local')
    logs(d,out);dump(out/'coverage.json',report)
    (out/'final.srt').write_text(subtitles(d,first,last),encoding='utf-8')
    if not a.check:
        state.update(status='rendering');dump(out/'run.json',state)
        state['output']=render(d,src.parent,out,first,last,a.width,a.track,not a.no_subs,a.crf,a.preset)
        state.update(status='decoded',video='final.mp4',burnedCaptions=not a.no_subs)
    dump(out/'run.json',state)
    print(json.dumps(state,ensure_ascii=False))
    return 0
if __name__=='__main__':
    try:sys.exit(main())
    except (OSError,ValueError,KeyError,TypeError,RuntimeError,sp.CalledProcessError) as e:
        sys.exit('archive: '+str(e))
