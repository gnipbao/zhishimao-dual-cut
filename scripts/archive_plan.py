#!/usr/bin/env python3
"""Prepare an editable portrait story from an edited camera track, captions and local, labelled material."""
from __future__ import annotations
import argparse, json, os, shutil, subprocess as sp, sys, re, math, tempfile
from pathlib import Path as P
from archive_cut import require, path_in, dump, probe, timing, check, logs, subtitles, digest
from bridge import captions

def normalized(text):return re.sub(r'[\W_]+','',text,flags=re.UNICODE).casefold()
def assign(cues,assets,placements,n,fps,has_mask):
    """Explicit placements win. Remaining cue matches rank by text specificity, then shot utility and diversity."""
    occupied=[];report=[];last={};chosen=[]
    def put(i,k,opts,automatic=False):
        require(k in assets,'Missing asset '+str(k))
        spec=assets[k];layout=opts.get('layout',spec.get('layout','auto'))
        role=spec.get('role') or 'illustration'
        if layout=='auto':
            if role=='record' and spec.get('song') and has_mask:layout='record'
            elif role in ('performance','interview','action'):layout='split'
            elif role in ('portrait','couple') and has_mask and cues[i]['start']<fps*6:layout='behind'
            elif role=='metaphor' and spec['kind']=='video':layout='full'
            else:layout='frame'
        if layout in ('behind','record') and not has_mask:
            if automatic:
                report.append({'cue':i+1,'asset':k,'note':'missing matte, use a split or supply a matching matte'})
                return False
            raise ValueError('Provide a matching --mask to place media behind the presenter')
        a=cues[i]['start']+opts.get('offset',0)
        count=opts.get('cues',spec.get('cues',1))
        require(type(count)==int and count>=1 and i+count<=len(cues),'Invalid cue span')
        b=cues[i+count-1]['end']
        b=min(b,a+opts.get('length',n))
        start=opts.get('in',spec.get('in',0));speed=opts.get('speed',spec.get('speed',1.))
        require(speed>0 and type(start)==int and start>=0,'Invalid playback rate or frame offset')
        require(0<=a<b<=n,'Invalid clip interval')
        if spec['kind']=='video':
            available=spec['count']-start
            span=math.floor((available-1)/speed)+1
            if a+span<b and automatic:b=a+max(0,span)
            require(b-a<=span or automatic,'Requested source interval is longer than the video: '+k)
        if b-a<round(fps*.55) and automatic:return False
        if any(x<b and y>a for x,y in occupied):
            if automatic:return False
            raise ValueError('Overlapping manual placements at cue '+str(i+1))
        # Keep data outside the rendering properties from overriding the master clock or file path.
        valid={'anchor','toAnchor','move','pan','title','titleOn','titleY','titleSize','kicker','shift','mark',
               'dim','solid','bottom','cameraAnchor','zoom','height','top','feather','enter','exit','dissolve',
               'flash','flare','flareY','grade','cameraGrade','captionY','song','artist','lyrics','palette',
               'other','change','words','lead1','lead2','anchorRight','items','cols','gridY','roomMargin'}
        extra={key:v for key,v in {**spec,**opts}.items() if key in valid}
        if spec['kind']=='video':extra.update({'in':start,'speed':speed})
        s=dict(start=a,end=b,mode=layout,media=k,role=role,**extra)
        chosen.append(s);occupied.append((a,b));last.setdefault(k,[]).append((a,b))
        report.append(dict(cue=i+1,asset=k,placement='match' if automatic else 'manual',role=role,mode=layout,start=a,end=b))
        return True
    for row in placements:
        i=row['cue']-1
        require(0<=i<len(cues),'Cue numbers start at 1')
        put(i,row['asset'],row)
    for i,c in enumerate(cues):
        text=normalized(c['text']);a=c['start']
        if any(x<c['end'] and y>a for x,y in occupied):continue
        candidates=[]
        for k,item in assets.items():
            terms=[normalized(t) for t in item.get('terms',[])]
            hits=[t for t in terms if t and t in text]
            if not hits:continue
            if any(a<end+8*fps and c['end']>start-8*fps for start,end in last.get(k,[])):continue
            rank=(max(map(len,hits)),item.get('priority',0),-len(last.get(k,[])),item.get('role') in ('wedding','couple'),item['kind']=='video')
            candidates.append((rank,k))
        for _,k in sorted(candidates,reverse=True):
            if put(i,k,{},True):break
    # Do not invent evidence when a sentence lacks an approved matching asset.
    seq=[];t=0
    for s in sorted(chosen,key=lambda x:x['start']):
        if t<s['start']:seq.append(dict(start=t,end=s['start'],role='presenter',mode='cam'))
        seq.append(s);t=s['end']
    if t<n:seq.append(dict(start=t,end=n,role='presenter',mode='cam'))
    return seq,report


def audio_clock(path):
    # Preserve stream offsets (e.g. phone MOV edit lists). Standalone WAV starts on frame zero.
    tree=json.loads(sp.check_output(['ffprobe','-v','error','-show_entries',
         'stream=codec_type,start_time,duration:format=duration,start_time','-of','json',str(path)]))
    a=next((s for s in tree['streams'] if s['codec_type']=='audio'),None)
    require(a is not None,'Audio track required for '+path.name)
    v=next((s for s in tree['streams'] if s['codec_type']=='video'),None)
    base=float((v or a).get('start_time',0));on=float(a.get('start_time',base))
    duration=float(a['duration']) if a.get('duration') else float(tree['format']['duration'])+float(tree['format'].get('start_time',0))-on
    return round((on-base)*48000),duration

def write_audio(raw,target,n,fps):
    offset,duration=audio_clock(raw)
    samples=round(n*48000/fps)
    require(-round(duration*48000)<offset<samples,'No sound intersects the picture')
    require(abs(duration+offset/48000-n/fps)<max(.06,1.5/fps),'The audio and camera end times do not agree')
    filters=['aresample=48000','asetpts=PTS-STARTPTS']
    if offset>0:filters.append(f'adelay={offset}S:all=1')
    if offset<0:filters+=['atrim=start_sample='+str(-offset),'asetpts=PTS-STARTPTS']
    filters+=['apad',f'atrim=end_sample={samples}']
    sp.run(['ffmpeg','-v','error','-nostdin','-n','-i',str(raw),'-map','0:a:0','-af',','.join(filters),
            '-ar','48000','-ac','2','-c:a','pcm_s16le',str(target)],check=True)
    return offset

def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('camera',type=P);p.add_argument('subs',type=P)
    p.add_argument('--bank',required=True,type=P,help='JSON with assets and optional manual placements')
    p.add_argument('--mask',type=P);p.add_argument('--mix',type=P,help='same-length final mix, otherwise retain camera audio')
    p.add_argument('--out',type=P,required=True)
    a=p.parse_args(argv);root=a.bank.resolve().parent;out=a.out.resolve()
    require(not out.exists(),'Choose a new project directory')
    c=probe(a.camera,True);n=c['n'];fps=round(c['fps'])
    require(abs(c['fps']-fps)<.0001 and 1<=fps<=60,'Supply a constant integer-rate camera master')
    require(c['w']*16==c['h']*9,'Use a 9:16 camera master')
    subs=captions(a.subs,fps,n)
    cues=[dict(start=x,end=y,text=t.replace('\n',' ')) for x,y,t in subs]
    timing(cues,n,'captions',False)
    bank=json.loads(a.bank.read_text(encoding='utf-8-sig'))
    require(isinstance(bank.get('assets'),dict),'Provide an assets object')
    media=bank['assets'];paths={}
    for k,r in media.items():
        require(isinstance(k,str) and k.strip() and r.get('role') and r.get('source') and r.get('rights'),'Every asset requires an id, role, source and rights note')
        require(r.get('kind') in ('video','photo'),'Asset kind must be photo or video')
        require(isinstance(r.get('terms',[]),list) and all(isinstance(t,str) for t in r.get('terms',[])),'terms must be a list of strings')
        if r.get('referenceCrop'):
            require(r.get('scope')=='project' and r.get('checked') is True,'Review reference permission and all sampled frames first: '+k)
        f=path_in(root,r['file']);paths[k]=f
        if r['kind']=='video':
            stream=probe(f,True);require(abs(stream['fps']-fps)<.0001,'Conform the frame rate of '+k)
            r['count']=stream['n']
        else:
            import cv2 as cv
            require(cv.imread(str(f)) is not None,'Unreadable photograph: '+k)
    shots,report=assign(cues,media,bank.get('placements',[]),n,fps,bool(a.mask))
    used=sorted({x for s in shots for x in ([s.get('media'),s.get('other')]+list(s.get('items') or [])) if x})
    require(used,'No matching visuals. Add a placement or a term actually spoken in these subtitles.')
    cam=dict(id='master',src='src/camera'+a.camera.suffix.lower(),start=0,end=n,offset=0)
    if a.mask:cam['matte']='src/foreground'+a.mask.suffix.lower()
    raw=a.mix or a.camera
    plan=dict(format='dual-cut/archive-1',fps=fps,width=1080,height=1920,frames=n,cuts=[cam],captions=cues,
              scenes=shots,assets={},audio={'mix':'src/master.wav'},title=bank.get('title',a.camera.stem))
    out.parent.mkdir(exist_ok=True,parents=True)
    with tempfile.TemporaryDirectory(dir=out.parent,prefix='.story-') as name:
        tmp=P(name).resolve();(tmp/'src').mkdir();(tmp/'assets').mkdir()
        shutil.copyfile(a.camera,tmp/cam['src'])
        if a.mask:shutil.copyfile(a.mask,tmp/cam['matte'])
        for idx,k in enumerate(used):
            f=paths[k];target='assets/'+str(idx+1).zfill(4)+f.suffix.lower()
            shutil.copyfile(f,tmp/target)
            row=dict(media[k],file=target,mute=True,sha256=digest(f));plan['assets'][k]=row
        plan['sourceAudioOffsetSamples']=write_audio(raw,tmp/'src/master.wav',n,fps)
        notes=check(plan,tmp);logs(plan,tmp);dump(tmp/'placements.json',report)
        dump(tmp/'plan.json',plan);dump(tmp/'coverage.json',notes)
        (tmp/'captions.srt').write_text(subtitles(plan),encoding='utf-8')
        require(not out.exists(),'Output already created')
        tmp.rename(out)
    print('Prepared',out/'plan.json',len(used),'assets,',len(shots),'scenes. Review before rendering.')
    return 0
if __name__=='__main__':
    try:sys.exit(main())
    except (OSError,ValueError,KeyError,TypeError,sp.CalledProcessError) as e:sys.exit('archive-draft: '+str(e))
