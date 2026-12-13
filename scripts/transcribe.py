#!/usr/bin/env python3
import argparse,json
from pathlib import Path
ap=argparse.ArgumentParser()
ap.add_argument('source');ap.add_argument('out',type=Path)
ap.add_argument('--model',default='small');ap.add_argument('--lang',default='zh')
ap.add_argument('--hint',default='');ap.add_argument('--allow-download',action='store_true')
args=ap.parse_args()
if args.out.exists():ap.error('choose a new output')
from faster_whisper import WhisperModel
model=WhisperModel(args.model,device='cpu',compute_type='int8',local_files_only=not args.allow_download)
segments,info=model.transcribe(args.source,language=args.lang,condition_on_previous_text=False,word_timestamps=True,initial_prompt=args.hint or None)
result=[dict(text=s.text,start=s.start,end=s.end,words=[dict(w=w.word,s=w.start,e=w.end,confidence=round(w.probability,4)) for w in s.words]) for s in segments]
args.out.parent.mkdir(parents=True,exist_ok=True)
with args.out.open('x',encoding='utf-8') as f:json.dump(result,f,ensure_ascii=False,indent=2)
print('ASR segments',len(result))

