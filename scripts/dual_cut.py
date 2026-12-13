#!/usr/bin/env python3
"""知识猫双工剪辑。一个项目，一份帧计划，按需接入外部工具。"""
from __future__ import annotations
import argparse,copy,datetime as dt,importlib.util,json,os,shutil,subprocess as sp,sys,time
from pathlib import Path as P
import assist,bridge,cut,hand_off,local_qc,motion_render,studio,editorial
from bridge import read,dump,require,relative
ROOT=P(__file__).resolve().parent.parent

def now():return dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')
def tool(name,args):
    sp.run([sys.executable,'-B',str(ROOT/'scripts'/name),*map(str,args)],check=True)
def info():
    data={k:bool(shutil.which(k)) for k in ['ffmpeg','ffprobe','fc-match','node','agy']}
    data['python']=sys.version.split()[0]
    data['archiveRender']=all(data.get(k) for k in ('ffmpeg','ffprobe','fc-match')) and all(importlib.util.find_spec(k) is not None for k in ('cv2','PIL','numpy'))
    data['numpy']=bool(importlib.util.find_spec('numpy'));data['codex']=bool(assist.codex_binary())
    data['FishKeyPresent']=bool(os.environ.get('FISH_AUDIO_API_KEY'))
    data['canvas']=bool(data['node'] and sp.run(['node','-e',"require('@napi-rs/canvas')"],cwd=ROOT,env=motion_render.node_env(),capture_output=True).returncode==0)
    data['three']=bool((ROOT/'vendor/three.cjs').exists())
    data['Renoise']='check host MCP tools at run time; this command makes no network requests'
    data['localRender']=all(data[x] for x in ['ffmpeg','ffprobe','fc-match','node','numpy','canvas','three'])
    print(json.dumps(data,indent=2,ensure_ascii=False))
    return 0 if data['localRender'] else 2

def pairs(rows):
    result={}
    for raw in rows or []:
        name,sep,path=raw.partition('=')
        require(sep and name and path and name not in result,'expected a unique NAME=VALUE')
        result[name]=path
    return result

def run_qc(board,folder,media=None):
    findings,stats=local_qc.check_storyboard(board)
    result=None
    if media:
        result=local_qc.inspect_video_file(media,board,findings,None)
        m=cut.meta(media)
        require(m['audio'] and m['count']==bridge.frame(board['duration_sec'],board['fps']),'wrong output duration or missing audio')
        require(abs(m['fps']-board['fps'])<.002 and (m['width'],m['height'])==(board['width'],board['height']),'export dimensions or FPS differ')
        require(result is not None and result.get('audio_codec'),'cannot verify media')
        result['path']=media.name
        result.update(frames=m['count'],sha256=hand_off.sha(media))
    summary={k+'s':sum(x['severity']==v for x in findings) for k,v in [('error','error'),('warning','warn')]}
    summary['status']='fail' if summary['errors'] else 'pass'
    q=dict(tool='zhishimao-dual-cut/local_qc.py',storyboard='storyboard.json',summary=summary,stats=stats,media=result,findings=findings)
    dump(folder/('qc_report.json' if media else 'preflight.json'),q)
    require(not summary['errors'],'QC blocked output. See '+str(folder/('qc_report.json' if media else 'preflight.json')))
    return q

def write_views(plan,out,style,materials,require_input):
    bridge.mark_ids(plan)
    dump(out/'plan.json',plan)
    render=bridge.validate(plan,out,media_required=require_input)
    board=bridge.board(render)
    dump(out/'storyboard.json',board)
    (out/'style-card.md').write_text(style,encoding='utf8')
    lines=['# 镜头与落点','','| 编号 | 全片帧号区间 | 镜头 | 关键词 | 落点帧 |','|---|---|---|---|---|']
    for q,z in zip(board['shots'],render['studio']['shots']):
        lines.append(f"| {q['id']} | [{z['start']}, {z['end']}) | {q['kind']} | {q['hit_word']} | {q['hit_frame']} |")
    (out/'shots.md').write_text('\n'.join(lines)+'\n',encoding='utf8')
    qc=run_qc(board,out)
    handoff=hand_off.export(out,plan,board,style,materials)
    return render,board,qc,handoff

def render(p,board,out,opt,cache):
    path=out/'final.mp4'
    if opt.jobs:
        motion_render.chunks(p,path,cache,opt.jobs)
    else:
        cut.render(copy.deepcopy(p),path,None,cache)
    qc=run_qc(board,out,path)
    grids=motion_render.contact(path,p,out/'review-frames',board)
    if opt.compare:
        before=opt.compare if isinstance(opt.compare,P) else p.get('source')
        if before:tool('compare.py',[before,path,out/'compare.mp4'])
        elif opt.review!='fix':raise ValueError('--compare needs a master, --review fix with changes, or --compare FILE')
    return qc,grids

def build_plan(opt,out):
    if opt.command=='demo':return read(ROOT/'assets/unified-demo.json')
    if opt.command=='draft':
        engine=studio.normalize_style(getattr(opt,'engine',studio.ID))
        h_val=opt.height if opt.height is not None else (1920 if engine==studio.COMMERCIAL_ID else 1440)
        p=bridge.from_subs(opt.media,opt.subs,out,is_voice=opt.voice_only,fps=opt.fps,width=opt.width,
           height=h_val,cards=opt.card,presenter=opt.presenter,headline=opt.headline,style=engine,mask=getattr(opt,'mask',None))
        if opt.original:
            decisions=editorial.suggest(p,out/'gemini.json',opt.gemini_model,opt.timeout) if opt.gemini else (
                read(opt.decisions) if opt.decisions else dict(summary='未指定删切，完整保留原片。',decisions=[]))
            return editorial.build(p,decisions,opt.media,opt.subs,out)
        return p
    src=opt.input.resolve()
    if src.is_dir():src=src/'plan.json'
    data=read(src)
    if 'shots' in data and 'studio' not in data:
        require(not opt.board,'--board supplements a motion timeline, not another storyboard')
        p=bridge.from_board(data,src.parent,out,source=opt.source,voice=opt.voice,
                            media={k:P(v) for k,v in pairs(opt.media).items()},allow_demo=False,video_mode=bool(opt.raw or opt.command=='receive'))
    else:
        p=bridge.rebase(data,src.parent,out)
        require(p.get('style') in studio.STYLES and 'studio' in p,
                'use a pixel-studio / commercial-head plan or editorial storyboard. For other legacy effects use scripts/cut.py')
        if opt.board:bridge.match_board(p,read(opt.board))
        if opt.voice:p['voice']=relative(opt.voice,out);p.pop('test',None)
        if opt.source:p['source']=relative(opt.source,out);p.pop('test',None)
        if getattr(opt,'mask',None):p['mask']=relative(opt.mask,out)
        for k,v in pairs(opt.media).items():p['media'][k]=relative(P(v),out)
    if opt.raw:
        require(opt.command!='receive','a return is already edited; do not supply --raw')
        require(not opt.source and not opt.voice and not p.get('voice') and not p.get('source'),'choose the original video OR the locked master')
        rawpath=bridge.rough(opt.raw,p,out)
        p.pop('test',None);p.pop('original',None);p['source']=relative(rawpath,out)
        if 'boardPresenter' not in p['studio']:p['studio']['presenter']='source'
    if opt.command!='receive' and (opt.raw or opt.source or opt.presenter):
        bridge.bind_video(p,opt.presenter)
    if opt.command=='receive':
        require(not any([opt.raw,opt.voice,opt.source]),'return is already edited; do not apply an input or cuts again')
        p=bridge.apply_return(p,out,opt.base,mixed=opt.mixed,burned=opt.burned,new_subs=opt.subs,replan=opt.replan)
    return p

def process(opt):
    start=time.monotonic();out=opt.out.resolve()
    require(not out.exists(),'choose a new output folder. Reuse --cache for completed shots')
    out.mkdir(parents=True)
    state={'skill':'zhishimao-dual-cut','version':3,'command':opt.command,'start':now(),'status':'building',
           'gemini':'not_called','codex':'not_called','cloud':{'submitted':False,'credits_used_by_runner':0},
           'reviewStatus':'pending','rendered':False}
    def record():
        state.update(updated=now(),elapsedSeconds=round(time.monotonic()-start,3))
        dump(out/'run.json',state)
    record()
    try:
        needs_render=opt.command in ('run','demo','receive')
        if opt.command=='receive':
            state['cloud'].update(returned_file=opt.base.name,return_sha256=hand_off.sha(opt.base),
                                  return_provenance='local_file',new_clock=opt.replan,mixed=opt.mixed,burned=opt.burned)
            if opt.receipt:
                receipt=read(opt.receipt)
                require(receipt.get('project_id') and receipt.get('version') is not None and receipt.get('sha256')==state['cloud']['return_sha256'],
                        'receipt must carry project_id, version, and the hash of this return')
                state['cloud'].update(return_provenance='user_supplied_receipt',
                    receipt={k:receipt[k] for k in ('project_id','version','sha256','credits') if k in receipt})
        original=opt.command=='draft' and opt.original
        if original and opt.gemini:state['gemini']='attempted';record()
        plan=build_plan(opt,out)
        if original:
            state['paperEdit']={'decisions':'decisions.json','preview':'cut-list.md','originalFrames':plan['original']['frames'],
                'reviewCount':sum(x['action']=='review' for x in plan['original']['protected'])}
            if opt.gemini:state['gemini']={'requested':opt.gemini_model,'scope':'original_srt_and_timing','status':'returned'}
        if opt.hook:plan['studio']['hook']=opt.hook
        if opt.title:plan.setdefault('editMeta',{})['title']=opt.title
        if 'shots' not in plan['studio']:plan['studio']['shots']=studio.build(plan)
        bridge.mark_ids(plan)
        if opt.style:style=opt.style.read_text(encoding='utf-8-sig')
        else:
            style='本地渲染以 plan.json 的实际设置为准。保留原意、换气和停顿，避免字幕重复和悬念抢先。'
            if opt.command not in ('draft','demo'):
                path=opt.input if opt.input.is_dir() else opt.input.parent
                if (path/'style-card.md').exists():style=(path/'style-card.md').read_text(encoding='utf8')
        if (opt.gemini and not original) or opt.advice:
            initial=bridge.board(bridge.validate(plan,out,media_required=needs_render))
            if opt.gemini:
                state['gemini']='attempted';record()
                rec=assist.run('gemini',initial,None,out/'gemini.json',opt.gemini_model,timeout=opt.timeout)
                state['gemini']={'requested':opt.gemini_model,'scope':'text_and_timing','status':'returned'}
            else:
                rec=assist.check_locations(assist.validate(read(opt.advice)),initial);dump(out/'imported-edits.json',rec)
                state['importedEdits']=True
            if rec['verdict']=='needs_review':
                dump(out/'plan.json',plan);raise ValueError('review the flagged shots before continuing')
            if rec['changes']:
                plan,changes=bridge.approve_edits(plan,rec['changes']);dump(out/'edit-log.json',changes)
            state['changes']=len(rec['changes'])
        render_plan,board,preq,packet=write_views(plan,out,style,pairs(opt.material),needs_render)
        state.update(status='ready_for_review',preflight=preq['summary'],master='plan.json',
          frames=plan['frames'],fps=plan['fps'],shots=len(board['shots']),captions=len(plan.get('captions',[])))
        state['cloud']['packet']=packet['stage'];record()
        if not needs_render:
            (out/'captions.srt').write_text(cut.srt(plan),encoding='utf8')
            print('Prepared',out,'(not sent to Renoise)');return 0
        cache=opt.cache.resolve() if opt.cache else out/'.frames'
        cache.mkdir(parents=True,exist_ok=True)
        state['status']='rendering';record()
        qc,frames=render(render_plan,board,out,opt,cache)
        state.update(rendered=True,qc=qc['summary'],status='rendered',video='final.mp4',digest=qc['media']['sha256'])
        record()
        if opt.review!='off' or opt.review_json:
            if opt.review_json:
                review=assist.check_locations(assist.validate(read(opt.review_json)),board);dump(out/'imported-review.json',review)
                state['reviewSource']='imported';sender='导入的复核意见'
            else:
                images=frames if opt.attach_frames else []
                state['codex']='attempted';record()
                review=assist.run('codex',board,qc,out/'codex_review.json',opt.model,opt.effort,images,opt.timeout)
                state['codex']=dict(status='returned',model_requested=opt.model,effort_requested=opt.effort,
                                     attached_grids=len(images),sent_audio=False)
                sender='Codex CLI 结构化复核'
            changes=[];after=None
            state['reviewStatus']=review['verdict']
            if opt.review=='fix' and review['changes'] and review['verdict']!='needs_review':
                draft,changes=bridge.approve_edits(plan,review['changes'])
                target=out/'revision';target.mkdir()
                draft=bridge.rebase(draft,out,target)
                dump(target/'edits.json',changes)
                rp,b2,_,_=write_views(draft,target,style,pairs(opt.material),True)
                after=render(rp,b2,target,opt,cache)[0]
                if opt.compare:
                    tool('compare.py',[out/'final.mp4',target/'final.mp4',target/'review-compare.mp4'])
                    state['revisionComparison']='revision/review-compare.mp4'
                state.update(video='revision/final.mp4',master='revision/plan.json',digest=after['media']['sha256'],
                             rechecked=after['summary'],reviewStatus='revised_locally_recheck_reviewer_notes')
            if opt.compare and not changes and opt.compare is True and not render_plan.get('source'):
                state['comparisonNote']='no alternate footage or applied change to compare'
            assist.diff(out/'dual_review_diff.md',sender,changes,review,after['summary'] if after else None)
            if review['verdict']!='pass' or review['changes'] or review['findings']:state['status']='review_required'
            else:state['status']='reviewed'
        print('Output',out/state['video'],'status:',state['status'])
        return 0
    except Exception as exc:
        state['status']='blocked';state['error']=type(exc).__name__;raise
    finally:record()

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    sub=ap.add_subparsers(dest='command',required=True)
    archival={'archive':('archive_cut','audit or render a portrait story plan'),
              'archive-draft':('archive_plan','arrange an edited master and a labelled media bank'),
              'archive-scan':('archive_scan','inspect changes and sample a reference locally')}
    if len(sys.argv)>1 and sys.argv[1] in archival:
        import importlib
        route=importlib.import_module(archival[sys.argv[1]][0])
        return route.main(sys.argv[2:])
    for command,(_,hint) in archival.items():
        sub.add_parser(command,help=hint)

    sub.add_parser('doctor',help='offline dependency check')
    voice=sub.add_parser('voice',help='synthesize only the supplied text on Fish Audio S3 Pro Free')
    voice.add_argument('text',type=P);voice.add_argument('--out',required=True,type=P);voice.add_argument('--voice-id',default=os.environ.get('FISH_AUDIO_VOICE_ID',''))
    for name,helps in [('demo','offline demo with built-in original plates'),('draft','derive plan and brief from edited material and SRT'),('prepare','plan and clean cloud brief, local only'),('run','local render and QC'),('receive','conform an edited master, render and QC')]:
        q=sub.add_parser(name,help=helps)
        q.add_argument('--out',type=P,required=True,help='new project folder')
        q.add_argument('--style',type=P,help='path to style-card.md')
        q.add_argument('--title')
        q.add_argument('--hook',choices=sorted(local_qc.VALID_HOOKS))
        q.add_argument('--material',action='append',help='verified local_label=material:ID or task:ID')
        if name=='draft':
            q.add_argument('media',type=P);q.add_argument('subs',type=P)
            q.add_argument('--engine',choices=list(studio.STYLES),default=studio.ID,help='pixel-studio (virtual cat/explainer) or commercial-guru / commercial-head (business/finance talking head; celebrity/biographical stories use archive subcommands)')
            q.add_argument('--mask',type=P,help='optional synced Apple Vision portrait matte (.mkv)')
            q.add_argument('--voice-only',action='store_true');q.add_argument('--fps',type=int,default=30)
            q.add_argument('--width',type=int,default=1080);q.add_argument('--height',type=int,default=None)
            q.add_argument('--card',type=P,action='append',default=[]);q.add_argument('--presenter',choices=['cat','source','auto'])
            q.add_argument('--headline')
            q.add_argument('--original',action='store_true',help='derive a paper edit from the original camera video and its subtitles')
            q.add_argument('--decisions',type=P,help='local original-frame decisions (use with --original)')
        elif name!='demo':
            q.add_argument('input',type=P,help='plan.json, storyboard.json, or prepared directory')
            q.add_argument('--board',type=P,help='merge matching editorial notes into a native frame plan')
            if name!='receive':q.add_argument('--presenter',choices=['source','cat','auto'],help='override the legacy presenter when binding real video or audio')
            q.add_argument('--voice',type=P);q.add_argument('--source',type=P,help='edited master')
            q.add_argument('--mask',type=P,help='optional synced portrait matte (.mkv)')
            q.add_argument('--raw',type=P,help='one unedited video with an approved cut list')
            q.add_argument('--media',action='append',help='local asset_key=path')
        if name=='receive':
            q.add_argument('--base',type=P,required=True);q.add_argument('--receipt',type=P)
            q.add_argument('--replan',action='store_true');q.add_argument('--subs',type=P)
            q.add_argument('--mixed',action='store_true');q.add_argument('--burned',action='store_true')
        q.add_argument('--timeout',type=int,default=300)
        manual=q.add_mutually_exclusive_group()
        manual.add_argument('--gemini',action='store_true',help='send only shot text and timing to the local agy client for a proposal')
        manual.add_argument('--advice',type=P,help='apply reviewed local suggestions without network')
        q.add_argument('--gemini-model',default='gemini-4-neon-high')
        if name in ('run','demo','receive'):
            q.add_argument('--jobs',type=int,choices=range(1,5),help='use restartable shot checkpoints with N render workers')
            q.add_argument('--cache',type=P,help='same directory allows --jobs to reuse completed shots')
            q.add_argument('--compare',type=P,nargs='?',const=True,help='make a video comparison with the source or specified path')
            q.add_argument('--review',choices=['off','audit','fix'],default='off',help='request a Codex audit, or apply supported changes to a revision')
            q.add_argument('--review-json',type=P,help='substitute a provided review; --review fix applies it')
            q.add_argument('--model',default='gpt-6.3-astra');q.add_argument('--effort',default='ultra')
            q.add_argument('--attach-frames',action='store_true',help='include local JPEG sheets in an explicitly requested Codex review')
    a=ap.parse_args()
    if a.command=='doctor':return info()
    if a.command=='receive' and any([a.source,a.raw,a.voice]):
        ap.error('a return is already edited; do not supply other input tracks')
    if a.command=='draft':
        if a.original and a.voice_only:ap.error('use --original with an uncut video and SRT')
        if a.decisions and (not a.original or a.gemini):ap.error('use --decisions with --original and without --gemini')
    if a.command=='voice':
        require(not a.out.exists() and a.out.suffix.lower()=='.wav','choose a new .wav file')
        tool('tts_male.py',['--text-file',a.text,'--engine','fish','--voice',a.voice_id,'--out',a.out]);return 0
    if getattr(a,'attach_frames',False) and (a.review=='off' or a.review_json):
        ap.error('--attach-frames needs live --review audit or fix')
    return process(a)
if __name__=='__main__':
    try:sys.exit(main())
    except (ValueError,TypeError,KeyError,IndexError,OSError,RuntimeError,sp.SubprocessError) as e:
        print('dual-cut:',str(e)[:580],file=sys.stderr);sys.exit(1)
