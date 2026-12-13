"""Offline integration checks for archive-draft, archive-scan, archive, and source timing."""
import copy, json, subprocess as sp, sys, tempfile, unittest, wave
from pathlib import Path as P
import numpy as np,cv2 as cv
import archive_cut as edit
from archive_plan import assign,write_audio

CLI=P(__file__).resolve().with_name('dual_cut.py')
def ff(*args):
    sp.run(['ffmpeg','-v','error','-nostdin','-n',*map(str,args)],check=True)
def invoke(*args,success=True):
    r=sp.run([sys.executable,'-B',str(CLI),*map(str,args)],text=True,capture_output=True)
    if success and r.returncode:raise AssertionError(r.stderr[-980:])
    if not success and not r.returncode:raise AssertionError('Expected rejection')
    return r
def read(x):return json.loads(x.read_text())
class Archive(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp=tempfile.TemporaryDirectory(prefix='archive-check-');p=P(cls.temp.name).resolve();cls.p=p
        ff('-f','lavfi','-i','testsrc2=size=360x640:rate=30','-f','lavfi','-i','sine=frequency=367:sample_rate=48000','-t','4','-c:v','libx264','-threads','2','-x264-params','force-cfr=1','-c:a','pcm_s16le',p/'cam.mov')
        ff('-f','lavfi','-i','color=black:s=360x640:r=30','-vf','drawbox=x=108:y=160:w=144:h=380:color=white:t=fill,format=gray','-t','4','-c:v','ffv1',p/'mask.mkv')
        ff('-f','lavfi','-i','testsrc2=size=448x252:rate=30','-f','lavfi','-i','sine=frequency=755:sample_rate=48000','-t','1.55','-c:v','libx264','-threads','2','-c:a','aac',p/'action.mp4')
        ff('-f','lavfi','-i','color=c=red:s=430x380:r=30','-frames:v','1',p/'two.png')
        (p/'speech.srt').write_text('1\n00:00:00,000 --> 00:00:01,000\n那天两人第一次合奏\n\n2\n00:00:01,000 --> 00:00:02,100\n安静地等着\n\n3\n00:00:02,100 --> 00:00:03,500\n第一次登台\n',encoding='utf-8')
        cfg=read(CLI.parents[1]/'templates/archive-bank.json')
        cfg['assets']['group']['file']='two.png';cfg['assets']['stage']['file']='action.mp4'
        edit.dump(p/'bank.json',cfg)
        invoke('archive-draft',p/'cam.mov',p/'speech.srt','--bank',p/'bank.json','--mask',p/'mask.mkv','--out',p/'master')
        cls.d=read(p/'master/plan.json')
    @classmethod
    def tearDownClass(cls):cls.temp.cleanup()

    def test_audio_offset(self):
        # A camera whose first audio packet is one frame late (and the converse) must retain sync.
        p=self.p
        for offset in [.04,.2,-.04]:
            tag=str(offset)
            video=p/(tag+'.mov');wav=p/(tag+'.wav')
            ff('-f','lavfi','-i','color=s=180x320:r=25:d=2','-itsoffset',str(offset),
               '-f','lavfi','-i','sine=frequency=377:sample_rate=48000:duration='+str(2-offset),
               '-c:v','libx264','-threads','1','-c:a','pcm_s16le',video)
            shift=write_audio(video,wav,50,25)
            if offset>0:self.assertEqual(shift,round(offset*48000))
            with wave.open(str(wav)) as w:
                self.assertEqual(w.getnframes(),96000)
                pcm=np.frombuffer(w.readframes(96000),'<i2').reshape(-1,2)[:,0]
            first=int(np.flatnonzero(abs(pcm)>128)[0])
            self.assertLessEqual(abs(first-max(0,shift)),3)
        # Some MOV muxers suppress negative edit lists. Also test a delayed video stream.
        ff('-itsoffset','0.04','-f','lavfi','-i','color=s=180x320:r=25:d=2',
           '-f','lavfi','-i','sine=frequency=379:sample_rate=48000:duration=2.04',
           '-fps_mode','passthrough','-c:v','libx264','-threads','1','-c:a','pcm_s16le',p/'vlate.mov')
        shift=write_audio(p/'vlate.mov',p/'vlate.wav',50,25);self.assertEqual(shift,-1920)
        original=np.frombuffer(sp.check_output(['ffmpeg','-v','error','-i',str(p/'vlate.mov'),'-ac','2','-f','s16le','-']),'<i2').reshape(-1,2)
        with wave.open(str(p/'vlate.wav'))as w:
            actual=np.frombuffer(w.readframes(96000),'<i2').reshape(-1,2)
        self.assertTrue(np.array_equal(actual,original[1920:1920+96000]))

    def test_survey(self):
        p=self.p;invoke('archive-scan',p/'cam.mov','--step','1','--out',p/'scan')
        self.assertEqual(read(p/'scan/scan.json')['samples'],4)
        self.assertTrue((p/'scan/grid-001.jpg').stat().st_size>1500)
        self.assertEqual(len((p/'scan/review.tsv').read_text().splitlines()),5)
    def test_edit_and_sync(self):
        p=self.p;d=self.d
        self.assertEqual([s['mode'] for s in d['scenes']],['behind','cam','split','cam'])
        self.assertEqual([s['start'] for s in d['scenes']],[0,30,63,105])
        invoke('archive',p/'master','--out',p/'test','--width','360','--range',12,115)
        report=read(p/'test/run.json')
        self.assertEqual(report['output']['n'],103)
        self.assertTrue((p/'test/final.srt').read_text().startswith('1\n00:00:00,000 --> 00:00:00,600'))
        v=cv.VideoCapture(str(p/'test/final.mp4'));ok,first=v.read()
        self.assertTrue(ok);self.assertGreater(float(first[:80,:,2].mean()),210)
        self.assertLess(float(first[:80,:,0].mean()),27)
        v.release()
        buf=sp.check_output(['ffmpeg','-v','error','-nostdin','-i',str(p/'test/final.mp4'),'-map','0:a','-vn','-ac','1','-ar','48000','-f','f32le','-'])
        a=np.frombuffer(buf,'<f4')[96000:144000]
        self.assertEqual(int(np.abs(np.fft.rfft(a)).argmax()),367)
        self.assertIn('Choose a new output',invoke('archive',p/'master','--out',p/'test',success=False).stderr)
    def test_source_guards(self):
        p=self.p/'master'
        for error,key,val in [('overlapping','start',12),('gap','start',31)]:
            d=copy.deepcopy(self.d);d['scenes'][1][key]=val
            with self.assertRaisesRegex(ValueError,error):edit.check(d,p)
        d=copy.deepcopy(self.d);d['scenes'][2]['in']=16
        with self.assertRaisesRegex(ValueError,'needs'):edit.check(d,p)
        d=copy.deepcopy(self.d);del d['cuts'][0]['matte']
        with self.assertRaisesRegex(ValueError,'matte'):edit.check(d,p)
        d=copy.deepcopy(self.d);d['assets']['group']['referenceCrop']=True
        with self.assertRaisesRegex(ValueError,'permission'):edit.check(d,p)
        d=copy.deepcopy(self.d);d['assets']['group']['file']='../two.png'
        with self.assertRaisesRegex(ValueError,'outside project'):edit.check(d,p)
        d=copy.deepcopy(self.d);d['captions'][0]['style']='track'
        with self.assertRaisesRegex(ValueError,'record title'):edit.check(d,p)
    def test_keywords_and_scope(self):
        bank={'one':dict(terms=['登台'],role='portrait',kind='photo'),
              'two':dict(terms=['第一次登台'],role='performance',kind='video',count=50)}
        seq,log=assign(self.d['captions'],bank,[],120,30,False)
        self.assertEqual([x.get('media') for x in seq],[None,'two',None])
        self.assertEqual(log[0]['cue'],3)
        with self.assertRaisesRegex(ValueError,'Overlapping'):
            assign(self.d['captions'],bank,[dict(cue=1,asset='one'),dict(cue=1,asset='two')],120,30,False)
        with self.assertRaisesRegex(ValueError,'longer'):
            assign(self.d['captions'],bank,[{'cue':3,'asset':'two','in':36}],120,30,False)
    def test_v3_upgrades(self):
        # Verify grid growth collage, vertical optical flare, record lyrics, EXIF/rotate photo fix, and cam breathing zoom
        p=self.p/'master'
        d=copy.deepcopy(self.d)
        d['assets']['group']['rotate']=90
        d['scenes']=[
            dict(start=0,end=30,mode='grid',role='portrait',items=['group','group'],cols=2,move=[0.95,1.08],title='成长史',roomMargin=True),
            dict(start=30,end=65,mode='record',role='record',media='group',song='Test|Song',artist='ARTIST · 2020',palette='#514755',
                 lyrics=['First line of lyrics','第二行歌词'],flare=6),
            dict(start=65,end=120,mode='cam',role='presenter',move=[1.0,1.06]),
        ]
        d['captions'][0]['style']='formula';d['captions'][0]['tint']='合奏'
        edit.dump(p/'plan_v3.json',d)
        report=edit.check(d,p)
        self.assertEqual(report['sceneCount'],3)
        invoke('archive',p/'plan_v3.json','--out',self.p/'v3_out','--width','360','--range',0,90)
        self.assertEqual(read(self.p/'v3_out/run.json')['output']['n'],90)
if __name__=='__main__':unittest.main(verbosity=2)
