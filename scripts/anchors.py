#!/usr/bin/env python3
"""Place word events on an edit. No media upload or inference.
This teaching tool handles positive constant-speed clips. All inputs use one CFR timebase.
Word boundaries are source frame edges. Removed intervals disappear. Repeats get fresh IDs.
"""
from fractions import Fraction
import argparse,json,math
from pathlib import Path

def check(ok,msg):
    if not ok:raise ValueError(msg)

def place(rate,src,zero,t):
    return Fraction(t-src)/rate+zero

def display_frame(t):
    return math.ceil(t)

def prepare(k,frames=12,lead=0,threshold=.90,curve="outCubic"):
    check(type(k) is int and type(frames) is int and frames>0 and type(lead) is int and lead>=0,'integer cue, duration and buffer required')
    check(curve in ('cut','linear','outCubic','inOutSine') and 0<threshold<=1,'unknown ease or threshold')
    if curve=='cut':return k
    time={'linear':threshold,'outCubic':1-(1-threshold)**(1/3),'inOutSine':math.acos(1-2*threshold)/math.pi}[curve]
    return k-math.ceil(frames*time-1e-11)-lead

def remap(clips,words,opts=None):
    used=set();out=[];opts=opts or {}
    for c in clips:
        a,b,p=c['in'],c['out'],c['at']
        check(all(type(v) is int and v>=0 for v in (a,b,p)) and b>a,'bad clip')
        check(isinstance(c['id'],str) and c['id'] and c['id'] not in used,'unique, non-empty string clip IDs required')
        used.add(c['id']);rate=Fraction(str(c.get('rate',1)))
        check(rate>0,'reverse, freeze and ramps need an explicit source map')
        for wi,w in enumerate(words):
            if w['src']!=c['src']:continue
            u,v=w['in'],w['out']
            check(type(u) is int and type(v) is int and 0<=u<v,'bad word interval')
            start,end=max(a,u),min(b,v)
            if end<=start:continue
            k=display_frame(place(rate,a,p,start));last=display_frame(place(rate,a,p,end))
            check(last>k,'word becomes shorter than one frame on this output clock; merge and inspect')
            target=prepare(k,**opts)
            out.append({'clip':c['id'],'word':w.get('id',wi),'text':w['text'],'source':[start,end],
                        'result':[k,last],'clipped':start!=u or end!=v,
                        'moveAt':max(p,target),'revealAt':k,'needsPreroll':target<p})
    return sorted(out,key=lambda r:(r['result'][0],r['clip']))

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('plan',type=Path);parser.add_argument('output',type=Path)
    args=parser.parse_args();q=json.loads(args.plan.read_text(encoding='utf8'))
    events=remap(q['clips'],q['words'],q.get('motion'))
    with args.output.open('x',encoding='utf8') as f:json.dump(dict(fps=q['fps'],events=events),f,indent=2,ensure_ascii=False)
    print('events:',len(events),'review clipped or insufficient handles:',sum(r['clipped'] or r['needsPreroll'] for r in events))
