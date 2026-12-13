#!/usr/bin/env python3
"""CLI for audited frame edits. Plan files contain data only; --scene opts into trusted local JS."""
import os,subprocess as sp,sys,json,shutil,tempfile,re,argparse,hashlib,math
from pathlib import Path as P
from fractions import Fraction
import studio
HERE=P(__file__).resolve().parent
def run(*cmd):
    sp.run(list(map(str,cmd)),check=True)
def ff(*args): run('ffmpeg','-v','error','-y','-nostdin',*args)
def meta(f):
    result=json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(f)]))
    v=next(s for s in result['streams'] if s['codec_type']=='video' and not s.get('disposition',{}).get('attached_pic'))
    audio=any(s['codec_type']=='audio' for s in result['streams'])
    w,h=v['width'],v['height']
    if any(int(s.get('rotation',0))%180==90 for s in v.get('side_data_list',[])):w,h=h,w
    return {'width':w,'height':h,'duration':float(v.get('duration') or result['format']['duration']),'fps':float(Fraction(v['avg_frame_rate'] if v['avg_frame_rate']!='0/0' else v['r_frame_rate'])),'audio':audio,'count':int(v.get('nb_frames',0))}
def new(f):
    if f.exists():raise ValueError('Output exists. Choose a new version: '+str(f))
    f.parent.mkdir(parents=True,exist_ok=True)
def save(p,d):
    p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def inspect(f,out):
    new(out);out.mkdir()
    m=meta(f);save(out/'media.json',m)
    ff('-i',f,'-an','-vf',f"scale=256:-2,drawtext=text='%{{pts\\:hms}}':fontsize=15:x=6:y=6:fontcolor=white:box=1:boxcolor=black@0.6,fps={12/m['duration']},tile=4x3:padding=3",'-frames:v','1','-q:v','2',out/'overview.jpg')
    if m['audio']:
        r=sp.run(['ffmpeg','-nostats','-hide_banner','-i',str(f),'-vn','-af','silencedetect=n=-35dB:d=0.24,ebur128=peak=true','-f','null','-'],stderr=sp.PIPE,text=True,check=True)
        (out/'audio.txt').write_text('\n'.join(s for s in r.stderr.splitlines() if 'silence_' in s)+'\n'+r.stderr.split('Summary:')[-1])
    print(m)
def check(p,root,planning=False):
    F=p['fps']; n=p['frames']
    if type(F)!=int or not 1<=F<=120 or type(n)!=int or n<=0:raise ValueError('positive integer fps / frames required')
    if any(type(p.get(x))!=int or p[x]<64 or p[x]%2 for x in ('width','height')): raise ValueError('even dimensions required')
    for k in ['source','mask','music','voice']:
        if p.get(k):
            f=(root/p[k]).resolve(strict=True);p[k]=str(f)
            if k in ['mask','source'] and round(meta(f)['duration']*F)<n:raise ValueError(k+' too short')
    if not p.get('source') and not p.get('test') and not (p.get('style') and p.get('voice')):raise ValueError('source missing')
    if p.get('preserveMix'):
        if not p.get('source') or any(p.get(k) for k in ['voice','music','echo','effects']) or p.get('studio',{}).get('sfx',True):
            raise ValueError('A finished mix must have only the original audio and sfx=false')
    for name,file in p.get('media',{}).items():
        if name in ('source','mask','music','voice'):raise ValueError('reserved media key')
        if not re.fullmatch(r'[A-Za-z][A-Za-z0-9_-]*',name):raise ValueError('invalid media key')
        p['media'][name]=str((root/file).resolve(strict=True))
    last=0
    for a,b,t in p.get('captions',[]):
        if not(type(a)==type(b)==int and last<=a<b<=n and t.strip()):raise ValueError('caption order or bounds: '+str([a,b,t]))
        last=b
    for e in p.get('events',[]):
        a,b=e['start'],e['end']
        if not(type(a)==type(b)==int and 0<=a<b<=n and a<=e.get('hit',a)<b):raise ValueError('invalid event '+str(e))
        if e['kind'] not in ('behind','type','metric','target','underline','list','pulse','push','wipe'):raise ValueError('unknown event '+e['kind'])
        if e['kind']=='behind' and not (p.get('mask') and p.get('source')):raise ValueError('behind requires mask')
        if e['kind']=='metric' and not e.get('sourceNote'):raise ValueError('metric needs sourceNote')
        if e['kind']=='push' and any(a<q<b for q in p.get('cuts',[])):raise ValueError('push spans a cut')
    studio.prepare(p,planning=planning)
    for e in p.get('effects',[]):
        if not 0<=e['at']<n/F:raise ValueError('sound outside video')
    return p
def stamp(f,F):
    ms=round(1000*f/F);return f'{ms//3600000:02d}:{ms//60000%60:02d}:{ms//1000%60:02d},{ms%1000:03d}'
def srt(p):
    return '\n\n'.join(f"{i+1}\n{stamp(a,p['fps'])} --> {stamp(b,p['fps'])}\n{t}" for i,(a,b,t) in enumerate(p.get('captions',[])))+'\n'
def framecache(path,k,p,root):
    stat=P(path).stat();dim=f"{p['width']}:{p['height']}";rate=p['fps']
    key=hashlib.sha256(str((path,stat.st_size,stat.st_mtime_ns,dim,k,rate,p['frames'])).encode()).hexdigest()[:18]
    dst=root/key;dst.mkdir(exist_ok=True,parents=True)
    if k not in ('mask','source') and P(path).suffix.lower() in ('.png','.jpeg','.jpg','.webp','.bmp'):
        if not (dst/'ok').is_file():
            ff('-i',path,'-frames:v',1,'-q:v','1',dst/'000000.jpg')
            (dst/'ok').write_text('ready')
        return [str(dst),1]
    cnt=p['frames'] if k in ['source','mask'] else round(meta(path)['duration']*rate)
    if not (dst/'ok').is_file():
        vf=f'fps={rate}'
        if k in ['mask','source']:vf+=f',scale={dim}:force_original_aspect_ratio=increase:flags=lanczos,crop={dim},setsar=1'
        else:vf+=',setsar=1'
        ff('-i',path,'-an','-vf',vf,'-frames:v',cnt,'-q:v','1','-pix_fmt','yuvj444p','-start_number',0,dst/'%06d.jpg')
        if len(list(dst.glob('*.jpg')))!=cnt:raise ValueError(f'{k} decoded count mismatch. Conform file to CFR')
        (dst/'ok').write_text('ready')
    return [str(dst),cnt]
def audio_options(report):
    if isinstance(report,dict) and report.get('mode')=='copy_aac':return ['-c:a','copy']
    return ['-c:a','aac','-b:a','224k','-ar','48000']
def audio(p,tmp):
    import numpy as np
    import sound
    n=round(p['frames']*48000/p['fps'])
    def read(f):
        buf=sp.check_output(['ffmpeg','-v','error','-i',f,'-vn','-ar','48000','-ac','2','-f','f32le','-'])
        q=np.frombuffer(buf,dtype='<f4').reshape(-1,2)[:n]
        return np.pad(q,((0,n-len(q)),(0,0)))
    speaker=p.get('voice') or p.get('source')
    if speaker and (p.get('voice') or meta(speaker)['audio']):
        if p.get('vocalPolish') and not p.get('preserveMix'):
            # Broadcast commercial talking-head vocal polish: clean rumble, gentle presence, tight LRA before limiting
            af='highpass=f=80,equalizer=f=3000:width_type=o:width=1.4:g=2.0,acompressor=threshold=-20dB:ratio=2.5:attack=12:release=140:makeup=2'
            buf=sp.check_output(['ffmpeg','-v','error','-i',speaker,'-vn','-af',af,'-ar','48000','-ac','2','-f','f32le','-'])
            q=np.frombuffer(buf,dtype='<f4').reshape(-1,2)[:n]
            v=np.pad(q,((0,n-len(q)),(0,0)))
        else:
            v=read(speaker)
    else:
        v=np.zeros((n,2),dtype='float32')
    studio.motion(p,v)
    if p.get('preserveMix'):
        codec=sp.check_output(['ffprobe','-v','error','-select_streams','a:0','-show_entries','stream=codec_name','-of','csv=p=0',speaker],text=True).strip()
        if not codec:raise ValueError('return contains no mixed audio')
        return P(speaker),{'mode':'copy_aac' if codec=='aac' else 'encode_aac','input_codec':codec,'music_added':False,'fx_added':False}
    if p.get('echo'):
        a,b,sec,db=p['echo']; x=round(a*48000);y=round(b*48000);z=x+round(sec*48000)
        if not 0<=x<y<=n or z<y or z+y-x>n:raise ValueError('echo range')
        q=v[x:y].copy();edge=min(300,len(q)//4)
        q[:edge]*=np.linspace(0,1,edge)[:,None];q[-edge:]*=np.linspace(1,0,edge)[:,None]
        v[z:z+len(q)]+=q*10**(db/20)
    if p.get('music'):
        m=read(p['music']);t=np.arange(n)/48000
        z=np.pad(v,((0,(-n)%480),(0,0))).reshape(-1,960)
        raw=np.clip((20*np.log10(np.sqrt(np.mean(z*z,axis=1))+1e-6)+41)/20,0,1)
        env=[];val=0.
        for j in range(len(raw)):
            peak=max(raw[j:j+6]);val+=(peak-val)*(.44 if peak>val else .025);env.append(val)
        duck=np.interp(t,np.arange(len(env))*.01,env)
        vol=np.clip(t/.12,0,1)*np.clip((n/48000-t)/.8,0,1)*10**((p.get('musicDb',-15)-duck*p.get('duck',6))/20)
        v+=m*vol[:,None]
    fx,report=sound.render({'duration':n/48000,'effects':p.get('effects',[])})
    v+=fx
    wav=tmp/'premix.wav';sound.write_wav(wav,v*(.92/max(.92,float(np.max(np.abs(v))))))
    def measure(f):return qc_audio(f)['LUFS']
    gain=0.;out=tmp/'audio.wav';meter=measure(wav)
    if meter!=None:
        gain=p.get('lufs',-15)-meter
        for j in range(2):
            ff('-i',wav,'-af',f'volume={gain}dB,aresample=96000,alimiter=limit=0.79:attack=4:release=75:level=false:latency=1,aresample=48000','-c:a','pcm_s24le',out)
            delta=p.get('lufs',-15)-measure(out)
            if abs(delta)<.2:break
            gain+=delta
        return out,report
    return wav,report
def qc_audio(src):
    z=sp.run(['ffmpeg','-hide_banner','-nostats','-xerror','-i',str(src),'-af','ebur128=peak=true','-vn','-f','null','-'],stderr=sp.PIPE,text=True,check=True).stderr.split('Summary:')[-1]
    m=re.search(r'I:\s*(-?[\d.]+) LUFS',z);t=re.search(r'Peak:\s*(-?[\d.]+) dBFS',z)
    return {'LUFS':float(m[1]) if m and t else None,'dBTP':float(t[1]) if t else None}
def render(p,out,scene,cache,stills=None,span=None):
    if p.get("customCaptions") and not scene: raise ValueError("customCaptions requires --scene")
    out=out.resolve();new(out)
    if not stills and out.suffix!='.mp4':raise ValueError('choose .mp4')
    if not stills:
        for ext in ['.srt','.qc.json']:new(out.with_suffix(ext))
    with tempfile.TemporaryDirectory(dir=out.parent) as t:
        tmp=P(t);F=p['fps'];n=p['frames'];dest=tmp/'out.mp4'
        cache=P(cache).resolve() if cache else tmp/'cache'
        m={k:p[k] for k in ['source','mask'] if p.get(k)}
        for k in p.get('media',{}):
            if k in ('source','mask'):raise ValueError('reserved key')
        m.update(p.get('media',{}));p['cache']={k:framecache(f,k,p,cache) for k,f in m.items()}
        lo,hi=0,n
        if span:
            if stills or not re.fullmatch(r'[0-9]+:[0-9]+',span):raise ValueError('use one --span IN:OUT, without --stills')
            lo,hi=map(int,span.split(':'))
            if not (0<=lo<hi<=n):raise ValueError('invalid span')
        wav,report=audio(p,tmp);save(tmp/'plan.json',p)
        if span:
            clip=tmp/'slice.wav'
            ff('-i',wav,'-af',f'atrim=start_sample={round(48000*lo/F)}:end_sample={round(48000*hi/F)},asetpts=PTS-STARTPTS','-c:a','pcm_s24le',clip)
            wav=clip
            if p.get('preserveMix'):report=dict(report,mode='encode_aac')

        cmd=['node',str(HERE/'paint.cjs'),str(tmp/'plan.json')]
        if p.get('style') in studio.STYLES:cmd.append(str(studio.script_for(p['style'])))
        elif scene:cmd.append(str(P(scene).resolve(strict=True)))
        env=os.environ.copy()
        bundled=P.home()/'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules'
        if (bundled/'@napi-rs/canvas').exists():
            cur=env.get('NODE_PATH','')
            if str(bundled) not in cur.split(os.pathsep):
                env['NODE_PATH']=str(bundled)+(os.pathsep+cur if cur else '')
        if stills:
            if not all(type(f)==int and 0<=f<n for f in stills):raise ValueError('frame out of range')
            if len(cmd)==3:cmd.append('')
            target=tmp/'stills';target.mkdir()
            sp.run(cmd+['--stills',str(target),json.dumps(stills)],env=env,check=True)
            target.rename(out);print('stills:',out,len(stills));return
        if span:
            if len(cmd)==3:cmd.append('')
            cmd.extend(['--span',str(lo),str(hi)])
        with sp.Popen(cmd,stdout=sp.PIPE,env=env) as gen:
            r=sp.run(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgba','-s',f"{p['width']}x{p['height']}",'-r',str(F),'-i','pipe:0','-i',str(wav),'-map','0:v','-map','1:a:0','-c:v','libx264','-crf','15','-preset','fast','-threads','6','-pix_fmt','yuv420p',*audio_options(report),'-movflags','+faststart',str(dest)],stdin=gen.stdout)
            gen.stdout.close();code=gen.wait()
            r.check_returncode()
            if code:raise RuntimeError('painter failed')
        mm=meta(dest);mm.update(qc_audio(dest));mm['sound']=report
        if p.get('style'):mm.update(style=p['style'],shots=[(q['kind'],q['start'],q['end']) for q in p['studio']['shots']])
        if span:
            mm['sourceSpan']=[lo,hi];mm['timebase']='Original shot and SFX metadata use full-program time'
            p=dict(p,captions=[[max(0,a-lo),min(hi-lo,b-lo),txt] for a,b,txt in p.get('captions',[]) if a<hi and b>lo])
        if mm['count']!=hi-lo or not mm['audio']:raise RuntimeError('short render')
        run('ffmpeg','-v','error','-xerror','-i',dest,'-f','null','-')
        dest.rename(out);save(out.with_suffix('.qc.json'),mm);out.with_suffix('.srt').write_text(srt(p),encoding='utf-8')
        print(out,mm['duration'],mm['LUFS'],mm['dBTP'])
def rough(plan,out):
    p=json.loads(plan.read_text());src=(plan.parent/p['source']).resolve(strict=True);m=meta(src)
    F=p['fps'];end=0;chain=[];parts=[];total=0;mapping=[]
    if not m['audio']:raise ValueError('rough needs original sound')
    for i,(a,b) in enumerate(p['keep']):
        if not(type(a)==type(b)==int and end<=a<b<=round(F*m['duration'])):raise ValueError('check ordered keep intervals')
        chain.extend([f'[0:v]fps={F},trim=start_frame={a}:end_frame={b},settb=1/{F},setpts=N[v{i}]',f'[0:a]aresample=48000,atrim=start_sample={round(a*48000/F)}:end_sample={round(b*48000/F)},asetpts=PTS-STARTPTS,afade=t=in:d=0.005,afade=t=out:st={max(0,(b-a)/F-.005)}:d=0.005[a{i}]'])
        parts.append(f'[v{i}][a{i}]');end=b;mapping.append({'in':a,'out':b,'new':total});total+=b-a
    if not total:raise ValueError('no kept frames')
    chain+=[''.join(parts)+f'concat=n={len(parts)}:v=1:a=1[v][a]']
    new(out);new(out.with_suffix('.map.json'))
    ff('-i',src,'-filter_complex',';'.join(chain),'-map','[v]','-map','[a]','-r',F,'-c:v','libx264','-pix_fmt','yuv420p','-crf',15,'-c:a','aac','-b:a','192k',out)
    if meta(out)['count']!=total:raise ValueError('frame count mismatch')
    save(out.with_suffix('.map.json'),{'fps':F,'frames':total,'keep':mapping})
def main():
    ap=argparse.ArgumentParser();ap.add_argument('op',choices=['inspect','check','render','rough','test']);ap.add_argument('input',type=P);ap.add_argument('out',type=P,nargs='?');ap.add_argument('--scene');ap.add_argument('--cache');ap.add_argument('--style',choices=list(studio.STYLES));ap.add_argument('--span',help='render just IN:OUT global frames, end excluded');ap.add_argument('--stills',help='comma-separated zero-based frames; output is a new directory');a=ap.parse_args()
    if a.op=='test':a.out=a.input;a.input=HERE.parent/'assets'/('studio-test.json' if a.style else 'start.json')
    if a.op!='check' and not a.out:ap.error('missing output')
    if a.op=='inspect':return inspect(a.input,a.out)
    if a.op=='rough':return rough(a.input,a.out)
    p=json.loads(a.input.read_text(encoding='utf-8'))
    if a.style:p['style']=a.style
    if p.get('style') and a.scene:ap.error('choose built-in --style or --scene, not both')
    p=check(p,a.input.resolve().parent)
    if a.op=='check':
        if p.get('customCaptions') and not a.scene:print('Custom captions require --scene for rendering',file=sys.stderr)
        print('OK',p['frames'],'frames');return
    render(p,a.out,a.scene,a.cache,[int(x) for x in a.stills.split(',')] if a.stills else None,a.span)
if __name__=='__main__':main()
