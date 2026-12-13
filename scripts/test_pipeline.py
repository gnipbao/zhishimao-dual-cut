#!/usr/bin/env python3
"""Offline acceptance suite. Uses synthetic moving frames, tones and explicitly local proposals."""
import hashlib,json,subprocess as sp,sys,tempfile,unittest,copy,os,shutil
from pathlib import Path as P
import assist,bridge,cut,hand_off,studio
from bridge import read,dump
ROOT=P(__file__).resolve().parent.parent
CLI=ROOT/'scripts/dual_cut.py'
def invoke(*args,blocked=None):
    env=dict(os.environ)
    for k in ('FISH_AUDIO_API_KEY','RENOISE_API_KEY','GEMINI_API_KEY','OPENAI_API_KEY'):env.pop(k,None)
    r=sp.run([sys.executable,'-B',str(CLI),*map(str,args)],capture_output=True,text=True,env=env)
    if blocked:
        assert r.returncode and blocked in r.stderr,(args,r.stderr[-640:])
    else:assert r.returncode==0,(args,r.stderr[-740:])
    return r
def tone(f,duration):
    cut.ff('-f','lavfi','-i','testsrc2=s=360x480:r=30','-f','lavfi','-i','sine=f=630:r=48000',
      '-t',duration,'-af','volume=5dB','-c:v','libx264','-crf',20,'-threads',2,'-c:a','aac',f)
def digest(path):
    return sp.check_output(['ffmpeg','-v','error','-i',str(path),'-map','0:a:0','-c:a','copy','-f','hash','-hash','sha256','-'])
def proposal(**changes):
    return dict(summary='离线测试数据',verdict='revise',findings=[],changes=[dict(id='s01',field=k,value=str(v),reason='验证帧号与字幕联动') for k,v in changes.items()])
def makeboard():
    return dict(title='同步验证',width=360,height=480,fps=30,duration_sec=3,
      cuts=[dict(id='a',source_id='main',source_start=0,source_end=1,edit_start=0,edit_end=1),
            dict(id='b',source_id='main',source_start=2,source_end=4,edit_start=1,edit_end=3)],
      shots=[dict(id='s01',kind='number_roll',start=0,end=3,caption='先猜一下，5%',value=5,unit='%',question='留多少',
        hit_word='5%',hit_frame=38,sourceNote='示例数据',sfx='tick',hook_type='blank_reveal',suspense=True)])
class Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if len(sys.argv)>1 and sys.argv[1].startswith('/'):
            cls.root=P(sys.argv.pop(1));cls.root.mkdir()
        else:
            cls.tmp=tempfile.TemporaryDirectory(prefix='dual-cut-tests-');cls.root=P(cls.tmp.name)
        cls.f=cls.root/'模拟回片.mp4';tone(cls.f,4)
        cls.f2=cls.root/'剪后回片.mp4';tone(cls.f2,3)
        for f,n in [(cls.f,4),(cls.f2,3)]:
            f.with_suffix('.srt').write_text(cut.srt(dict(fps=30,captions=[[0,30,'先看这里'],[31,n*30,'这个词要保留']])),encoding='utf8')
        cls.sb=cls.root/'board.json';dump(cls.sb,makeboard())
        cls.plan=cls.root/'草稿'
        invoke('draft',cls.f,cls.f.with_suffix('.srt'),'--out',cls.plan,'--hook','contrast','--width','360','--height','480')
    @classmethod
    def tearDownClass(cls):
        if hasattr(cls,'tmp'):cls.tmp.cleanup()
    def test_binding(self):
        target=self.root/'bound'
        invoke('prepare',self.sb,'--material','main=material:78','--out',target)
        packet=read(target/'renoise-handoff.json')
        self.assertFalse(packet['submitted'] or packet['needs_asset_binding'])
        self.assertIn('@material:78',packet['host_request']['brief'])
        self.assertNotIn('主声配乐',packet['host_request']['brief'])
        self.assertEqual(read(target/'plan.json')['captions'][1][:2],[38,90])
        invoke('prepare',self.sb,'--out',target,blocked='new output folder')
        invoke('prepare',self.sb,'--out',self.root/'badbinding','--material','main=https://invalid',blocked='use --material')
    def test_receive(self):
        dst=self.root/'接回'
        receipt=self.root/'mock.json';dump(receipt,dict(project_id='offline-demo',version=1,sha256=hand_off.sha(self.f)))
        invoke('receive',self.plan,'--base',self.f,'--receipt',receipt,'--mixed','--burned','--compare','--out',dst,'--jobs','2')
        p=read(dst/'plan.json');r=read(dst/'run.json')
        self.assertTrue(not p['studio']['subtitles'] and not p['effects'] and not p['studio']['sfx'] and p['preserveMix'])
        self.assertFalse(r['cloud']['submitted'])
        self.assertEqual(r['cloud']['return_provenance'],'user_supplied_receipt')
        self.assertEqual(digest(dst/'final.mp4'),digest(self.f))
        self.assertEqual(cut.meta(dst/'compare.mp4')['count'],120)
        self.assertTrue((dst/'final.srt').is_file())
        invoke('receive',self.plan,'--base',self.f2,'--receipt',receipt,'--out',self.root/'wrongreceipt',blocked='receipt must carry')
    def test_clock(self):
        dst=self.root/'重排'
        invoke('receive',self.plan,'--base',self.f2,'--out',self.root/'旧时间',blocked='duration differs')
        invoke('receive',self.plan,'--base',self.f2,'--replan','--subs',self.f2.with_suffix('.srt'),'--out',dst,'--mixed','--hook','contrast')
        p=read(dst/'plan.json')
        self.assertEqual([p['frames'],p['captions'][-1][1],cut.meta(dst/'final.mp4')['count']],[90,90,90])
        self.assertEqual(digest(dst/'final.mp4'),digest(self.f2))
        self.assertEqual(len(p['editMeta']['cuts']),1)
    def test_local_cut_fix(self):
        dst=self.root/'修正'
        patch=self.root/'review.json';dump(patch,proposal(revealAt=42))
        invoke('run',self.sb,'--raw',self.f,'--review','fix','--review-json',patch,'--jobs','1','--out',dst)
        state=read(dst/'run.json');before=read(dst/'plan.json');after=read(dst/'revision/plan.json')
        self.assertEqual(read(dst/'keep.json')['keep'],[[0,30],[60,120]])
        self.assertEqual(cut.meta(dst/'rough.mp4')['count'],90)
        self.assertEqual(state['codex'],'not_called')
        self.assertEqual(state['video'],'revision/final.mp4')
        self.assertEqual(state['rechecked']['errors'],0)
        self.assertEqual(before['captions'][1][0],38)
        self.assertEqual([after['captions'][0][1],after['captions'][1][0],after['studio']['focusAt']['2'],after['studio']['shots'][0]['revealAt'],round(after['effects'][0]['at']*30)],[42]*5)
        self.assertEqual(after['captions'],bridge.captions(dst/'revision/final.srt',30,90))
        self.assertEqual(read(dst/'revision/storyboard.json')['shots'][0]['hit_frame'],42)
        self.assertEqual(cut.meta(dst/'revision/final.mp4')['count'],90)
    def test_late_binding(self):
        for i,(wanted,kind) in enumerate([('source','host'),('source','orbit_3d'),('auto','orbit_3d'),('cat','host')]):
            sb=makeboard()
            sb['presenter']=wanted
            sb['shots']=[dict(id='main',kind=kind,start=0,end=3,text='看这里',caption='看这里',
                 hit_word='看',hit_frame=5,hook_type='contrast',occlusion=False)]
            path=self.root/f'late{i}.json';dump(path,sb)
            early=self.root/f'direct{i}';paper=self.root/f'paper{i}';late=self.root/f'bound{i}'
            invoke('prepare',path,'--source',self.f2,'--out',early)
            invoke('prepare',path,'--out',paper)
            invoke('prepare',paper,'--source',self.f2,'--out',late)
            for d in (early,late):
                p=read(d/'plan.json')
                self.assertEqual(p['studio']['presenter'],'cat' if wanted=='cat' else 'source')
                self.assertEqual(p['studio']['shots'][0]['kind'],'orbit' if kind=='orbit_3d' else kind)
    def test_each_caption(self):
        s=self.root/'too-short.srt'
        s.write_text(cut.srt(dict(fps=30,captions=[[0,41,'第一句'],[41,44,'太短又太长'*8],[44,90,'第三句']])),encoding='utf8')
        dst=self.root/'三行'
        invoke('draft',self.f,s,'--out',dst)
        findings=read(dst/'preflight.json')['findings']
        rules={x['rule_id'] for x in findings if x.get('frame')==41}
        self.assertEqual(rules,{'CAPTION_TOO_LONG','CAPTION_TOO_SHORT'})
    def test_sampling(self):
        import motion_render
        b={'duration_sec':8,'fps':30,'shots':[{'hit_frame':q} for q in (0,90,180)]}
        self.assertEqual(motion_render.marks_for(b),[0,3,89,90,93,179,180,183])
        b.update(shots=[dict(hit_frame=i*5,suspense=i%4==0) for i in range(40)])
        marks=motion_render.marks_for(b)
        self.assertTrue(len(marks)<=72 and all(s['hit_frame'] in marks for s in b['shots']))
        self.assertTrue(all(s['hit_frame']-1 in marks for s in b['shots'] if s['hit_frame'] and s.get('suspense')))
    def test_guard(self):
        p=bridge.from_board(makeboard(),self.root,self.root,allow_demo=True)
        with self.assertRaises(ValueError):bridge.approve_edits(p,proposal(revealAt=92)['changes'])
        with self.assertRaises(ValueError):assist.validate(proposal(source='/etc/passwd'))
        with self.assertRaises(ValueError):bridge.approve_edits(p,proposal(action='run')['changes'])
        sb=makeboard();sb['shots'][0]['lead_frames']=1
        with self.assertRaises(ValueError):bridge.from_board(sb,self.root,self.root)
        p['captions'][0][2]='5%'
        with self.assertRaises(ValueError):bridge.board(bridge.validate(p,self.root))
    def test_paper_edit(self):
        tmp=self.root/'paper';out=self.root/'realcut';dec=self.root/'decisions.json'
        s=self.root/'original.srt'
        s.write_text(cut.srt(dict(fps=30,captions=[[0,27,'保留开场'],[30,59,'重复'],[60,89,'保留原话'],[91,120,'最后一句']])),encoding='utf8')
        d=dict(summary='来自人工的离线测试',decisions=[dict(action='drop',start=30,end=60,reason='完整重复'),dict(action='protect',start=89,end=91,reason='换气')])
        dump(dec,d)
        invoke('draft',self.f,s,'--original','--decisions',dec,'--out',tmp,'--width',360,'--height',480)
        p=read(tmp/'plan.json')
        self.assertEqual(p['frames'],90)
        self.assertEqual(p['captions'],[[0,27,'保留开场'],[30,59,'保留原话'],[61,90,'最后一句']])
        self.assertTrue((tmp/'cut-list.md').exists())
        invoke('run',tmp,'--raw',self.f2,'--out',self.root/'changed',blocked='original video does not match')
        invoke('run',tmp,'--raw',self.f,'--out',out)
        self.assertEqual(cut.meta(out/'final.mp4')['count'],90)
        self.assertEqual(read(out/'keep.json')['keep'],[[0,30],[60,120]])
        d['decisions'][0]['start']=37;dump(dec,d)
        invoke('draft',self.f,s,'--original','--decisions',dec,'--out',self.root/'midword',blocked='inside a cue')
    def test_channel_contracts_offline(self):
        from unittest.mock import patch
        import editorial
        b=read(self.plan/'storyboard.json')
        def fake(cmd,*,input,cwd,env,**kwargs):
            self.assertNotIn('FISH_AUDIO_API_KEY',env)
            if '--print' in cmd:
                self.assertNotIn(self.f.name,cmd[-1])
                schema=json.loads(cmd[cmd.index('--json-schema')+1])
                if 'decisions' in schema['properties']:x={'summary':'仅测试','decisions':[]}
                else:x=proposal(pan='in')
                return sp.CompletedProcess(cmd,0,stdout=json.dumps({'status':'SUCCESS','structured_output':x}))
            self.assertIn('read-only',cmd)
            self.assertTrue((cwd/'grid-0.jpg').is_file())
            self.assertNotIn(self.f.name,input)
            self.assertEqual(read(cwd/'review.schema.json'),assist.AUDIT)
            dump(cwd/'result.json',proposal(pan='none'))
            return sp.CompletedProcess(cmd,0)
        with patch('assist.sp.run',side_effect=fake),patch('assist.shutil.which',return_value='mock-agy'),patch('assist.codex_binary',return_value='mock-codex'):
            result=editorial.suggest(read(self.plan/'plan.json'),self.root/'stub_paper.json','stub',4)
            self.assertEqual(result['decisions'],[])
            result=assist.run('gemini',b,None,self.root/'stub_motion.json','stub')
            self.assertEqual(result['changes'][0]['field'],'pan')
            result=assist.run('codex',b,None,self.root/'stub_review.json','stub','ultra',[self.f.with_suffix('.srt')])
            self.assertEqual(result['changes'][0]['value'],'none')
        self.assertEqual(read(ROOT/'templates/review-patch.schema.json'),assist.AUDIT)
        self.assertEqual(read(ROOT/'templates/original-decisions.schema.json'),editorial.FORMAT)
    def test_commercial_head_engine_and_qa(self):
        # 1. Draft & render a real 9:16 commercial-head mini video with vocalPolish + Codex live-action patches
        v916=self.root/'talk916.mp4'
        cut.ff('-f','lavfi','-i','testsrc2=s=360x640:r=30','-f','lavfi','-i','sine=f=440:r=48000',
               '-t','3','-af','volume=-6dB','-c:v','libx264','-crf',20,'-threads',2,'-c:a','aac',v916)
        srt916=v916.with_suffix('.srt')
        srt916.write_text(cut.srt(dict(fps=30,captions=[[0,45,'第一句痛点开场'],[45,90,'第二句直接反转']])),encoding='utf8')
        draft_dir=self.root/'com_draft'
        invoke('draft',v916,srt916,'--engine','commercial-head','--width','360','--height','640','--out',draft_dir)
        p=read(draft_dir/'plan.json')
        self.assertEqual(p['style'],'commercial-head')
        self.assertEqual(p['studio']['captionY'],0.735)
        self.assertTrue(p['vocalPolish'])
        # Patch live-action fields via Codex review patch
        patch=self.root/'com_patch.json'
        dump(patch,dict(summary='商业真人口播景别与影调校正',verdict='revise',findings=[],changes=[
            dict(id='s01',field='scale',value='1.16',reason='开头强化压迫感'),
            dict(id='s01',field='grade',value='warm_bright',reason='提亮人物肤色'),
            dict(id='s01',field='replacesCaption',value='true',reason='避免大字复读'),
        ]))
        out_dir=self.root/'com_run'
        invoke('run',draft_dir,'--review','fix','--review-json',patch,'--jobs','1','--out',out_dir)
        rev_p=read(out_dir/'revision/plan.json')
        self.assertEqual(rev_p['studio']['shots'][0]['scale'],1.16)
        self.assertEqual(rev_p['studio']['shots'][0]['grade'],'warm_bright')
        self.assertTrue(rev_p['studio']['shots'][0]['replacesCaption'])
        self.assertEqual(cut.meta(out_dir/'revision/final.mp4')['count'],90)
        # 2. Verify new commercial QA gates fire accurately on bad commercial boards
        import local_qc
        bad_sb=dict(
            fps=30,duration_sec=30,width=1080,height=1920,require_hook=False,
            style=dict(id='commercial-head',fonts=['PingFang SC','Songti SC'],accent_colors=['#ffd43b'],caption_y=0.86),
            shots=[
                dict(id='s01',kind='collage',start=0,end=6,hit_frame=5,text='Adam Sundana / CC BY-SA 2.0',caption='开头第一句，带逗号',kenBurns=False,media=['p1']),
                dict(id='s02',kind='broll_blur',start=6,end=14,hit_frame=200,text='太长空镜',caption='这里很长',media=['p1']),
                dict(id='s03',kind='cam',start=14,end=22,hit_frame=450,text='',caption='正常口播',scale=1.0),
                dict(id='s04',kind='pip_stack',start=22,end=30,hit_frame=700,text='收尾太杂乱',caption='收尾太杂乱',items=['一','二']),
            ],
        )
        findings,_=local_qc.check_storyboard(bad_sb)
        rules={f['rule_id'] for f in findings}
        for expected in ('CAPTION_UI_COLLISION','WATERMARK_TEXT_DETECTED','OPENING_STATIC_PPT',
                         'BROLL_TOO_LONG_NO_PRESENTER','OUTRO_CLUTTER','CAPTION_PUNCTUATION_NOISE',
                         'ASSET_DUPLICATE_USE','PRESENTER_PRESENCE_LOW'):
            self.assertIn(expected,rules)
    def test_dry(self):
        r=invoke('doctor')
        self.assertTrue(json.loads(r.stdout)['localRender'])
        self.assertEqual(read(self.plan/'run.json')['gemini'],'not_called')
        q=self.root/'offline-prep'
        invoke('prepare',ROOT/'templates/storyboard.template.json','--out',q)
        self.assertEqual(read(q/'preflight.json')['summary']['errors'],0)
        self.assertTrue(read(q/'renoise-handoff.json')['needs_asset_binding'])
if __name__=='__main__':
    unittest.main(argv=[sys.argv[0]],verbosity=2)
