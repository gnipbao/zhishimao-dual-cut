#!/usr/bin/env python3
"""Render a voice-only paper edit. No network calls. Keep source and output frame coordinates.
This does not ripple a video. For camera media use the exported keep list on picture + sound.
"""
import argparse, json, math, wave
from pathlib import Path
import numpy as np

def check(ok, why):
    if not ok: raise ValueError(why)

def validate(rows, proposal, limits, overrides):
    prev=0
    for i,r in enumerate(rows,1):
        check(r.get("id")==i and type(r["in"]) is int and type(r["out"]) is int and prev<=r["in"]<r["out"] and r.get("text"),f"cue {i} invalid")
        prev=r["out"]
    check(rows,"empty cues")
    groups=proposal.get('groups',[])
    cursor=1
    for g in groups:
        check(type(g.get("first")) is int and type(g.get("last")) is int and g["first"]==cursor and cursor<=g["last"]<=len(rows),"group gap or overlap")
        cursor=g["last"]+1
    check(not groups or cursor==len(rows)+1,"incomplete grouping")
    protect=[x['after'] for x in proposal.get('protect',[])]
    check(all(type(i) is int and 1<=i<len(rows) for i in protect),"invalid protected cue")
    caps={}
    for p in limits:
        i=p["after"]
        check(type(i) is int and 1<=i<len(rows) and i not in caps and rows[i-1]["out"]==p["from"] and rows[i]["in"]==p["to"],"stale/duplicate guard")
        check(type(p["maxTrim"]) is int and 0<=p["maxTrim"]<p["to"]-p["from"],"guard must leave room tone")
        caps[i]=p["maxTrim"]
    plan={}
    for cut in proposal['cuts']:
        i,t=cut["after"],cut["trim"]
        check(type(i) is int and i in caps and i not in plan and i not in protect and type(t) is int and 0<t<=caps[i],"modeled cut outside approved gap")
        plan[i]=dict(cut)
    for k,v in overrides.items():
        i=int(k)
        check(i in plan and type(v['trim']) is int and 0<=v['trim']<=caps[i] and v.get('note'),"review override outside guard")
        plan[i].update(v)
    return dict(sorted(plan.items()))

def render(wav,rows,proposal,limits,overrides,dst,fps=30,pad=0):
    check(type(fps) is int and fps>0 and type(pad) is int and pad>=0,"invalid fps or pad")
    plan=validate(rows,proposal,limits,overrides)
    check(not dst.exists(),"choose a new output directory")
    with wave.open(str(wav),'rb') as f:
        hz,ch=f.getframerate(),f.getnchannels()
        check(f.getsampwidth()==2 and hz>=8000 and hz%fps==0,"use PCM signed 16-bit WAV, integer samples per frame")
        data=np.frombuffer(f.readframes(f.getnframes()),dtype='<i2').reshape(-1,ch)
    spf=hz//fps
    n=math.ceil(len(data)/spf)
    check(rows[-1]['out']<=n,"cue outside media")
    data=np.pad(data.astype(np.float32),((0,n*spf-len(data)),(0,0)))
    parts=[];keep=[];c=0;acc=0
    # Alter only quiet verified gaps, never search within spoken spans.
    for i,s in plan.items():
        l,r=rows[i-1]['out'],rows[i]['in']
        t=s["trim"]
        if not t:continue
        check(t+2<=r-l,"no safe handles")
        # Avoid dense breath sounds. Favour quiet 1-frame handles, then centre.
        def energy(a):
            return np.mean(data[(a-1)*spf:(a+t+1)*spf]**2)**.5
        pos=min(range(l+1,r-t),key=lambda a:energy(a)+.35*abs(a+.5*t-.5*(l+r)))
        end=pos+t
        db=20*math.log10(max(.001,energy(pos))/32768)
        check(db < -42, f"gap {i} contains sound ({db:.2f} dBFS). Review before trimming")
        s.update(remove=[pos,end],resultJoin=pos-acc,gapRMS=round(db,2))
        keep.append([c,pos]);c=end;acc+=t
    keep.append([c,n])
    fade=max(1,round(.003*hz))
    for j,(a,b) in enumerate(keep):
        buf=data[a*spf:b*spf].copy()
        if j:buf[:fade]*=np.linspace(0,1,fade)[:,None]
        if b<n:buf[-fade:]*=np.linspace(1,0,fade)[:,None]
        parts.append(buf)
    out=np.concatenate(parts+[np.zeros((pad*spf,ch))]).round().astype('<i2')
    check(len(out)==(n-acc+pad)*spf,"sample drift")
    def retime(t):
        for p in plan.values():
            if p['trim'] and p['remove'][0]<=t<p['remove'][1]:raise ValueError("event in removed region")
        return t-sum(p['trim'] for p in plan.values() if p['trim'] and p['remove'][1]<=t)
    new=[dict(q,start=retime(q['in']),end=retime(q['out'])) for q in rows]
    check(all(q['end']-q['start']==q['out']-q['in'] for q in new),"spoken segment shortened")
    dst.mkdir(parents=True)
    with wave.open(str(dst/'voice.wav'),'wb') as f:
        f.setnchannels(ch);f.setsampwidth(2);f.setframerate(hz);f.writeframes(out.tobytes())
    result={'fps':fps,'sourceFrames':n,'trimmedFrames':acc,'padFrames':pad,'frames':n-acc+pad,'keep':keep,'cuts':list(plan.values()),'cues':new,'groups':proposal.get('groups',[])}
    (dst/'timeline.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print(f"{len(rows)} cues, {len(keep)-1} trims, {acc} frames removed, {len(out)/hz:.3f}s including tail")
    return result

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    for k in ['wav','cues','proposal','guards','out']:ap.add_argument(k,type=Path)
    ap.add_argument('--review',type=Path);ap.add_argument('--fps',type=int,default=30);ap.add_argument('--tail',type=int,default=0)
    a=ap.parse_args()
    load=lambda p:json.loads(p.read_text(encoding='utf8'))
    render(a.wav,load(a.cues),load(a.proposal),load(a.guards),load(a.review) if a.review else {},a.out,a.fps,a.tail)

if __name__=='__main__':main()
