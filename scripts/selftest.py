#!/usr/bin/env python3
"""Offline tests for the time map, guardrails, metadata and ship-ready motion plans."""
from pathlib import Path
import copy,json,math,subprocess,sys,tempfile,wave
import numpy as np
import anchors,cover_cut,pause_edit,cut,studio
base=Path(__file__).resolve().parents[1]
def load(s):return json.loads((base/'assets'/s).read_text(encoding='utf8'))
def fail(fn):
    try: fn()
    except ValueError:return
    raise AssertionError('invalid data accepted')

def main():
    for name in ['start.json','studio-test.json','flight-lab.json']:
        cut.check(load(name),base/'assets')
    s=load('word-map.json')
    out=anchors.remap(s['clips'],s['words'],s['motion'])
    assert [o['revealAt'] for o in out]==[60,120] and out[0]['moveAt']==53
    assert anchors.prepare(60,lead=2)==51 and anchors.prepare(60,curve='cut')==60
    assert 1-(1-7/12)**3>=.9>1-(1-6/12)**3
    assert not anchors.remap(s['clips'],[dict(src='B',text='x',**{'in':150,'out':158})])
    fail(lambda:anchors.remap([dict(s['clips'][0],rate=0)],s['words']))
    near=anchors.remap(s['clips'][:1],[dict(s['words'][0],**{'in':88,'out':103})])[0]
    assert near['needsPreroll'] and near['clipped'] and near['result']==[0,13]
    for label,extras in [('cameraMove',{'landings':[14,24,25,55]}),('cameraMove',{'entry':'none'}),('wires',{'lengths':[3,2,4]}),('wires',{'names':['only']}),('wires',{'hits':[60,65,85,111,381]})]:
        a=load('flight-lab.json')
        a['studio']['shots'][0 if label=='cameraMove' else 2][label]=extras
        fail(lambda:cut.check(a,base))
    for k,v in [('spin',[80,90]),('hand','wrong'),('action','incorrect')]:
        a=load('flight-lab.json');a['studio']['shots'][1][k]=v
        fail(lambda:cut.check(a,base))
    a={'fps':30,'frames':120,'audio':{'src':'A','in':0,'out':120,'at':0,'streamCopy':True},'picture':[{'src':'A','in':0,'out':32,'at':0},{'src':'B','in':12,'out':28,'at':32},{'src':'A','in':48,'out':120,'at':48}]}
    cover_cut.lint(a)
    for src,off in [(1,33),(2,47)]:
        q=copy.deepcopy(a);q['picture'][src]['at']=off;fail(lambda:cover_cut.lint(q))
    cues=[{'id':1,'in':5,'out':30,'text':'问'},{'id':2,'in':55,'out':86,'text':'答'}]
    limits=[{'after':1,'from':30,'to':55,'maxTrim':12}]
    prop={'cuts':[{'after':1,'trim':10}],'protect':[]}
    fail(lambda:pause_edit.validate(cues,dict(prop,protect=[{'after':1}]),limits,{}))
    fail(lambda:pause_edit.validate(cues,dict(prop,cuts=[{'after':1,'trim':14}]),limits,{}))
    with tempfile.TemporaryDirectory() as tmp:
        root=Path(tmp);sr=24000;f=root/'s.wav'
        pcm=np.zeros(90*800,dtype='<i2')
        for q in cues:pcm[q['in']*800:q['out']*800]=8400
        def save():
            with wave.open(str(f),'wb') as wav:
                wav.setframerate(sr);wav.setnchannels(1);wav.setsampwidth(2);wav.writeframes(pcm.tobytes())
        save()
        q=pause_edit.render(f,cues,prop,limits,{},root/'voice',30,0)
        assert q['frames']==80 and q['cues'][1]['start']==45
        pcm.fill(16000);save()
        fail(lambda:pause_edit.render(f,cues,prop,limits,{},root/'invalid',30,0))
    print('Offline checks passed')

if __name__=='__main__':main()
