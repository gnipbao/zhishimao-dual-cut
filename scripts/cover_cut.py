#!/usr/bin/env python3
"""Cut picture only. A is the locked master sound. Input spans are reviewed CFR frames."""
import argparse, hashlib, json, re, subprocess as sp
from pathlib import Path
from fractions import Fraction

def require(value, msg):
    if not value: raise ValueError(msg)

def probe(f):
    data=json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(f)]))
    vs=next(k for k in data['streams'] if k['codec_type']=='video')
    return {'w':vs['width'],'h':vs['height'],'frames':int(vs.get('nb_frames','0')),
            'fps':Fraction(vs['avg_frame_rate']),'rate':Fraction(vs['r_frame_rate']),
            'audio':[k for k in data['streams'] if k['codec_type']=='audio']}

def ahash(f):
    return sp.check_output(['ffmpeg','-v','error','-i',str(f),'-map','0:a:0','-c:a','copy','-f','hash','-hash','sha256','-'],text=True).strip()

def lint(plan):
    fps,n=plan['fps'],plan['frames']
    require(type(fps) is int and 0<fps<=120 and type(n) is int and n>0,'positive integer CFR/timebase expected')
    require(plan.get('audio')==dict(src='A',**{'in':0,'out':n,'at':0,'streamCopy':True}),'lock the full unmodified sound of A')
    t=0
    for j,row in enumerate(plan['picture']):
        a,b,c=row['in'],row['out'],row['at']
        require(row['src'] in ('A','B') and all(type(v) is int for v in [a,b,c]) and 0<=a<b and c==t, f'invalid timing at shot {j+1}')
        require(row['src']!='A' or c==a,'A must remain lip synced to its audio')
        t+=b-a
    require(t==n,'picture duration must match sound')

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('plan',type=Path);ap.add_argument('output',type=Path)
    args=ap.parse_args()
    data=json.loads(args.plan.read_text(encoding='utf-8'));lint(data)
    target=args.output.resolve()
    audit=target.with_suffix('.audit.json')
    require(target.suffix.lower()=='.mp4' and not (target.exists() or audit.exists()),'choose a new MP4 name')
    files=[(args.plan.parent/data[k]).resolve(strict=True) for k in ('A','B')]
    meta=list(map(probe,files));n,fps=data['frames'],data['fps']
    require(meta[0]['audio'] and meta[0]['audio'][0]['codec_name']=='aac','use an A master with AAC audio')
    require(meta[0]['frames']==n,'A length mismatch')
    require(all(m['fps']==fps and m['rate']==fps for m in meta),'conform sources to the plan CFR first')
    require(all((m['w'],m['h'])==(meta[0]['w'],meta[0]['h']) for m in meta),'use two plates of the same size')
    g=[];tags=[]
    for j,x in enumerate(data['picture']):
        k=0 if x['src']=='A' else 1
        require(x['out']<=meta[k]['frames'],'requested source range exceeds media')
        tag=f'[span{j}]'
        g.append(f"[{k}:v:0]trim=start_frame={x['in']}:end_frame={x['out']},settb=1/{fps},setpts=N,setsar=1"+tag)
        tags.append(tag)
    g.append(''.join(tags)+f'concat=n={len(tags)}:v=1:a=0,settb=1/{fps},setpts=N[out]')
    sp.run(['ffmpeg','-n','-v','error','-i',str(files[0]),'-i',str(files[1]),'-filter_complex',';'.join(g),
            '-map','[out]','-map','0:a:0','-r',str(fps),'-pix_fmt','yuv420p','-c:v','libx264','-crf','14','-threads','4','-preset','fast',
            '-c:a','copy','-map_metadata','-1','-movflags','+faststart',str(target)],check=True)
    output=probe(target)
    sp.run(['ffmpeg','-v','error','-xerror','-i',str(target),'-f','null','-'],check=True)
    x,y=ahash(files[0]),ahash(target)
    require(output['frames']==n and output['fps']==fps and x==y,'verify clip count, timebase, audio passthrough')
    audit.write_text(json.dumps(dict(frames=n,fps=fps,sourceAudio=x,outputAudio=y,audioIdentical=x==y,picture=data['picture']),indent=2,ensure_ascii=False)+'\n')
    print(n,'frames; main AAC track matches source')

if __name__=='__main__':main()
