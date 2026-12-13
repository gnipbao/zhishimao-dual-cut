#!/usr/bin/env python3
"""Assemble a reviewable caption plan from an edited clip and its SRT / ASR JSON."""
import argparse,json,re,os
from pathlib import Path as P
from cut import new,meta,check,save
import studio,copy,subprocess
ap=argparse.ArgumentParser();ap.add_argument('clip',type=P);ap.add_argument('captions',type=P);ap.add_argument('out',type=P);ap.add_argument('--fps',type=int);ap.add_argument('--size',help='WIDTHxHEIGHT')
ap.add_argument('--style',choices=[studio.ID]);ap.add_argument('--cards',type=P,nargs='+')
ap.add_argument('--mask',type=P);ap.add_argument('--presenter',choices=['cat','auto','source'],default=None)
ap.add_argument('--headline');ap.add_argument('--no-sfx',action='store_true')
ap.add_argument('--voice-only',action='store_true',help='Use an audio track with a Studio host')
ap.add_argument('--brand',default=None)
args=ap.parse_args();new(args.out)
if args.voice_only:
    if not args.style or args.mask or args.presenter=='source':ap.error('--voice-only requires a built-in style and no video mask or source presenter')
    info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_format','-show_streams','-of','json',str(args.clip)]))
    if not any(k['codec_type']=='audio' for k in info['streams']):ap.error('no voice stream')
    m={'duration':float(info['format']['duration'])}
else:m=meta(args.clip)
F=args.fps or (30 if args.style else round(m['fps']));N=round(F*m['duration'])
if args.size: W,H=map(int,args.size.split('x'))
elif args.style: W,H=1080,1440
else: W,H=m['width']//2*2,m['height']//2*2
s=args.captions.read_text(encoding='utf-8-sig')
if args.captions.suffix.lower()=='.json':
    cues=[(k['start'],k['end'],k['text']) for k in json.loads(s)]
else:
    def time(v):
        hh,mm,ss=v.replace(',','.').split(':');return int(hh)*3600+int(mm)*60+float(ss)
    cues=[]
    for block in re.split(r'\n\s*\n',s.strip()):
        lines=block.strip().splitlines()
        if lines and lines[0].strip().isdigit():lines=lines[1:]
        if not lines:continue
        a,b=lines[0].split('-->');cues.append((time(a.strip()),time(b.strip()),'\n'.join(lines[1:])))
if not cues:raise ValueError('No captions')
def frame(q):return min(N,round(q*F))
rows=[[frame(a),frame(b),t.strip()] for a,b,t in cues]
res={'source':os.path.relpath(args.clip.resolve(),args.out.parent.resolve()),'width':W,'height':H,'frames':N,'fps':F,'captions':rows,'events':[],'effects':[]}
for a,b,t in rows:
    if len(t.replace('\n',''))>20 or b-a<.4*F:print('Check reading time / line break',a,b,t)
if args.style:
    res['style']=args.style
    cfg=res['studio']=dict(presenter=args.presenter,sfx=not args.no_sfx)
    if args.voice_only:res['voice']=res.pop('source')
    if args.presenter is None:cfg['presenter']='cat'
    if args.brand is not None:cfg['brand']=args.brand
    if args.headline:cfg['headline']=args.headline
    if args.mask:res['mask']=os.path.relpath(args.mask.resolve(),args.out.parent.resolve())
    if args.cards:
        res['media']={'card'+str(i):os.path.relpath(f.resolve(),args.out.parent.resolve()) for i,f in enumerate(args.cards)}
        cfg['cards']=[dict(clip=k) for k in res['media']]
    cfg['shots']=studio.build(res)
elif args.cards or args.mask or args.headline or args.no_sfx or args.presenter is not None or args.brand is not None:
    ap.error('studio controls need --style pixel-studio')
check(copy.deepcopy(res),args.out.parent);save(args.out,res)
print('Drafted',len(rows),'cues. Pick a few semantic anchors after listening.')

