#!/usr/bin/env python3
"""Render synchronized two-up comparison with a single audio track, aligned at program zero."""
import argparse,subprocess as sp
from pathlib import Path
from cut import meta,new,ff,qc_audio
ap=argparse.ArgumentParser()
ap.add_argument('before',type=Path);ap.add_argument('after',type=Path);ap.add_argument('out',type=Path)
ap.add_argument('--audio',choices=['before','after'],default='after')
args=ap.parse_args()
a,b=map(meta,(args.before,args.after));new(args.out)
if abs(a['duration']-b['duration'])>1.1/min(a['fps'],b['fps']):ap.error('Unmatched timelines; conform the before and after first.')
if not [a,b][args.audio=='after']['audio']:ap.error('Selected audio is missing')
landscape=b['width']>b['height']
# Match the actual aspect ratio. No baked-in letterbox on a 3:4 tutorial.
w,h=((max(2,round(360*b['width']/b['height'])*2),720) if landscape else (720,max(2,round(360*b['height']/b['width'])*2)))
font='Avenir Next' if __import__('sys').platform=='darwin' else 'DejaVu Sans'
chains=[]
for j,title in enumerate(['01    /    BEFORE','02    /    AFTER']):
    color='0xffb866' if j else '0xeff8ff'
    chains.append(f"[{j}:v]fps={b['fps']},scale={w}:{h}:force_original_aspect_ratio=decrease,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2,setsar=1,pad=iw+8:ih+88:4:84:color=0x0b1117,drawtext=font='{font}':text='{title}':fontcolor={color}:fontsize=33:x=34:y=21[q{j}]")
chains.append('[q0][q1]'+('vstack' if landscape else 'hstack')+'=shortest=1[v]')
ff('-i',args.before,'-i',args.after,'-filter_complex',';'.join(chains),'-map','[v]','-map','1:a:0' if args.audio=='after' else '0:a:0','-c:v','libx264','-threads',5,'-crf',16,'-pix_fmt','yuv420p','-preset','fast','-c:a','aac','-b:a','224k','-shortest','-movflags','+faststart',args.out)
print(meta(args.out),qc_audio(args.out))
