"""Restartable whole-program render with per-shot H.264 checkpoints and ONE AAC encode."""
import concurrent.futures,copy,hashlib,json,os,subprocess as sp,tempfile
from pathlib import Path
from bridge import require, dump
from hand_off import sha
import cut,studio
HERE=Path(__file__).resolve().parent

def node_env():
    env=os.environ.copy()
    bundle=Path.home()/'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules'
    if (bundle/'@napi-rs/canvas').exists():
        cur=env.get('NODE_PATH','')
        if str(bundle) not in cur.split(os.pathsep):
            env['NODE_PATH']=str(bundle)+(os.pathsep+cur if cur else '')
    return env

def count(f):
    return cut.meta(f)['count']

def chunks(p,out,cache,jobs=2):
    """Use --cache across runs. Cache keys reflect the input plan, engine and all referenced bytes."""
    for f in [out,out.with_suffix('.srt'),out.with_suffix('.qc.json')]:cut.new(f)
    require(out.suffix=='.mp4' and 1<=jobs<=4,'expected a new mp4 and 1..4 workers')
    raw=copy.deepcopy(p)
    files={k:p[k] for k in ('source','voice','mask','music') if p.get(k)}
    files.update(p.get('media',{}))
    parts=[(str(k),sha(v)) for k,v in sorted(files.items())]
    for k in sorted([*HERE.glob('*.py'),*HERE.glob('*.cjs'),*(HERE/'styles').glob('*.cjs'),*(HERE.parent/'vendor').glob('*.cjs')]):
        parts.append((k.name,sha(k)))
    key=hashlib.sha256(json.dumps([parts,p],sort_keys=True,ensure_ascii=False).encode()).hexdigest()[:22]
    root=cache/key;root.mkdir(parents=True,exist_ok=True)
    F=p['fps'];n=p['frames'];env=node_env()
    with tempfile.TemporaryDirectory(dir=out.parent) as folder:
        tmp=Path(folder)
        inputs={k:v for k,v in files.items() if k not in ('voice','music') or k in p.get('media',{})}
        raw['cache']={k:cut.framecache(v,k,p,root/'frames') for k,v in inputs.items()}
        wav,report=cut.audio(raw,tmp)
        dump(tmp/'motion.json',raw)
        shots=raw['studio']['shots']
        def encode(idx):
            shot=shots[idx];lo,hi=shot['start'],shot['end']
            segment=root/f'part-{idx:04d}-{lo}-{hi}.mp4'
            stamp=segment.with_suffix('.sha256')
            if segment.is_file() and stamp.is_file() and stamp.read_text()==sha(segment) and count(segment)==hi-lo:
                print('reuse',idx+1,flush=True);return segment
            draft=tmp/segment.name
            cmd=['node',str(HERE/'paint.cjs'),str(tmp/'motion.json'),str(studio.script_for(p.get('style',studio.ID))),'--span',str(lo),str(hi)]
            with sp.Popen(cmd,stdout=sp.PIPE,env=env) as gen:
                proc=sp.run(['ffmpeg','-n','-v','error','-f','rawvideo','-pix_fmt','rgba','-s',f"{p['width']}x{p['height']}",
                             '-framerate',str(F),'-i','pipe:0','-an','-c:v','libx264','-crf','15','-preset','fast',
                             '-threads','4','-pix_fmt','yuv420p','-video_track_timescale',str(F*1000),str(draft)],stdin=gen.stdout)
                gen.stdout.close();status=gen.wait()
            require(status==0 and proc.returncode==0 and count(draft)==hi-lo,f'missing or incomplete shot {idx+1}')
            import shutil
            shutil.move(str(draft),str(segment))
            stamp.write_text(sha(segment))
            print(f"shot {idx+1}/{len(shots)}  {lo}:{hi}",flush=True)
            return segment
        with concurrent.futures.ThreadPoolExecutor(max_workers=jobs) as pool:
            paths=list(pool.map(encode,range(len(shots))))
        lst=root/'concat.txt'
        lst.write_text(''.join("file '"+x.name+"'\nduration "+format((s['end']-s['start'])/F,'.10f')+'\n' for x,s in zip(paths,shots)))
        dest=tmp/'output.mp4'
        cut.ff('-f','concat','-safe','1','-i',lst,'-i',wav,'-map','0:v','-map','1:a:0','-c:v','copy','-video_track_timescale',F*1000,
               *cut.audio_options(report),'-movflags','+faststart',dest)
        m=cut.meta(dest);require(m['count']==n and m['audio'],'incomplete render')
        m.update(cut.qc_audio(dest));m.update(style=p['style'],shots=len(shots),sound=report)
        sp.run(['ffmpeg','-v','error','-xerror','-i',str(dest),'-f','null','-'],check=True)
        dest.rename(out)
        dump(out.with_suffix('.qc.json'),m)
        out.with_suffix('.srt').write_text(cut.srt(raw),encoding='utf8')
    return m

def marks_for(board,limit=72):
    # Use the exported hit frames, including cues on the first frame after a cut.
    shots=board['shots'];n=round(board['duration_sec']*board['fps'])
    hits=[s['hit_frame'] for s in shots]
    key=[s['hit_frame'] for s in shots if s.get('suspense') or s.get('teaching_example')]
    marks=set()
    def add(seq):
        pts=sorted({x for x in seq if 0<=x<n}-marks)
        room=limit-len(marks)
        if room<=0:return
        if len(pts)>room:
            pts=[pts[round(j*(len(pts)-1)/(room-1))] for j in range(room)] if room>1 else [pts[len(pts)//2]]
        marks.update(pts)
    add(key);add(hits)
    add(k-1 for k in key)
    add(k-1 for k in hits)
    add(k+3 for k in key)
    add(k+3 for k in hits)
    return sorted(marks)

def contact(master,p,folder,board=None):
    """Label actual editorial anchors. Record all skipped anchors if sample space runs out."""
    if board is None:
        from bridge import board as derive
        board=derive(p)
    marks=marks_for(board)
    dump_info=[{'id':s['id'],'hit':s['hit_frame'],'sampled':s['hit_frame'] in marks,
                'previous':s['hit_frame']-1 in marks} for s in board['shots']]
    out=[];folder.mkdir(parents=True,exist_ok=True)
    dump(folder/'coverage.json',dump_info)
    for k in range(0,len(marks),24):
        sel=marks[k:k+24];cols=min(len(sel),6);rows=(len(sel)+cols-1)//cols
        vf="select='"+"+".join(f"eq(n,{j})" for j in sel)+"',scale=270:-2:flags=lanczos,setsar=1,pad=iw:ih+26:0:26:color=0x141821,"
        vf+=f"drawtext=font='monospace':text='F %{{eif\\:round(t*{p['fps']})\\:d}}':fontsize=16:fontcolor=0x7fe5de:x=9:y=4,tile={cols}x{rows}:nb_frames={len(sel)}:padding=2:color=0x383850"
        path=folder/f'frames-{len(out)+1}.jpg'
        sp.run(['ffmpeg','-v','error','-n','-i',str(master),'-vf',vf,'-frames:v','1','-q:v','2',str(path)],check=True,stderr=sp.PIPE)
        out.append(path)
    dump(folder/'frames.json',marks)
    return out
