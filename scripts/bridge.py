"""Data-only conversion between editorial seconds, rendered frames and a returned master."""
from __future__ import annotations
import copy, json, math, os, re, subprocess as sp
from fractions import Fraction
from pathlib import Path
import studio
from cut import check, meta, srt

def require(ok,reason):
    if not ok: raise ValueError(reason)
def read(path):
    return json.loads(Path(path).read_text(encoding='utf-8-sig'))
def dump(path,obj):
    Path(path).write_text(json.dumps(obj,ensure_ascii=False,indent=2,allow_nan=False)+'\n',encoding='utf8')
def relative(f,root):
    return os.path.relpath(Path(f).resolve(),root.resolve())
def frame(t,fps):
    x=Fraction(str(t))*fps
    return math.floor(x+Fraction(1,2))
def rebase(src,origin,target):
    p=copy.deepcopy(src)
    if p.get('style') in studio.STYLES:p['style']=studio.normalize_style(p['style'])
    for key in ('source','voice','music','mask'):
        if p.get(key):p[key]=relative(origin/p[key],target)
    p['media']={k:relative(origin/path,target) for k,path in p.get('media',{}).items()}
    for key in ['cache','mouth']:p.pop(key,None)
    return p
def audio_info(f):
    data=json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(f)]))
    track=next((s for s in data['streams'] if s['codec_type']=='audio'),None)
    require(track is not None,'missing audio stream: '+Path(f).name)
    return float(track.get('duration') or data['format']['duration'])
def captions(path,fps,n):
    raw=path.read_text(encoding='utf-8-sig')
    values=[]
    if path.suffix.lower()=='.json':
        data=json.loads(raw)
        if isinstance(data,dict):
            require(data.get('fps')==fps and data.get('frames')==n and 'cues' in data,'expected the matching pause_edit timeline')
            return [[x['start'],x['end'],x['text']] for x in data['cues']]
        values=[(x['start'],x['end'],x['text']) for x in data]
    else:
        def sec(s):
            h,m,t=s.replace(',','.').split(':')
            return int(h)*3600+int(m)*60+float(t)
        for block in re.split(r'\n\s*\n',raw.strip()):
            ls=block.splitlines()
            if ls and ls[0].strip().isdigit():ls=ls[1:]
            require(len(ls)>=2 and '-->' in ls[0],'expected SRT input')
            a,b=ls[0].split('-->',1)
            values.append((sec(a.strip()),sec(b.strip().split()[0]),'\n'.join(ls[1:])))
    require(values,'empty captions')
    out=[[frame(a,fps),frame(b,fps),t.strip()] for a,b,t in values]
    if out and out[-1][1]==n+1:out[-1][1]=n
    require(all(0<=a<b<=n for a,b,_ in out),'caption outside current duration; supply subtitles from the edited version')
    return out
def from_subs(media,subs,root,*,is_voice=False,fps=30,width=1080,height=1440,cards=(),presenter=None,headline=None,style=studio.ID,mask=None):
    style=studio.normalize_style(style)
    duration=audio_info(media) if is_voice else meta(media)['duration']
    n=frame(duration,fps)
    is_com=(style==studio.COMMERCIAL_ID)
    cfg=dict(presenter=presenter or ('source' if is_com else ('cat' if is_voice else 'source')),headline=headline or '')
    if is_com:
        cfg.update(captionY=.735,splitCaptionY=.505,stripPunctuation=True,vocalPolish=True)
    p={'style':style,'width':width,'height':height,'frames':n,'fps':fps,
       'voice' if is_voice else 'source':relative(media,root),'studio':cfg,
       'captions':captions(subs,fps,n),'media':{},'effects':[],'events':[]}
    if is_com:
        p['vocalPolish']=True;p['lufs']=-14
    if mask:
        p['mask']=relative(mask,root)
    if cards:
        cfg['cards']=[]
        for i,f in enumerate(cards):
            key='item'+str(i+1);p['media'][key]=relative(f,root)
            cfg['cards'].append(dict(clip=key,label=Path(f).stem[:9]))
    cfg['shots']=studio.build(p)
    return p

ALIAS={'monitor_3d':'monitor','timeline_link':'link','orbit_3d':'ring','number_roll':'reveal',
       'metric':'reveal','counter':'reveal','fullscreen_text':'quote','checklist':'list','broll':'source','whitespace':'host','typing':'host'}
FX={'whoosh':'sweep','click':'tick','pop':'drop','strike':'impact','impact_soft':'paper','buzz_soft':'return'}
KNOWN_FX={'sweep','impact','tick','drop','connect','send','return','paper','chime','dial','shutter'}
EDIT_KEYS=('id','hit_word','hit_frame','lead_frames','suspense','zoom','fullscreen_text','intentional_whitespace',
           'hook_type','sourceNote','note','teaching_example','broll_note')
def editorial_info(sb):
    return {k:copy.deepcopy(sb[k]) for k in ['title','project','style','audio','cuts','presenter','require_hook'] if k in sb}
def match_board(p,sb):
    """Attach annotations without changing native animation timings or voice."""
    require(p['fps']==sb['fps'],'board FPS differs')
    require(frame(sb['duration_sec'],p['fps'])==p['frames'],'board duration differs')
    for k in ('width','height'):
        if k in sb:require(p[k]==sb[k],f'board {k} differs')
    shots=p['studio']['shots']
    require(len(shots)==len(sb['shots']),'board/plan shot count differs')
    for z,x in zip(shots,sb['shots']):
        for k in ['start','end']:require(z[k]==frame(x[k],p['fps']),'board/plan boundary differs at '+str(x.get('id')))
        z['edit']={k:x[k] for k in EDIT_KEYS if k in x}
    p['editMeta']=editorial_info(sb)
    return p

def from_board(sb,origin,root,*,source=None,voice=None,media=None,allow_demo=False,video_mode=False):
    """Translate a Gemini/legacy board. Positions refer to the post-cut master."""
    F=sb['fps'];require(type(F) is int and 1<=F<=120,'integer output FPS required')
    n=frame(sb['duration_sec'],F)
    mode=sb.get('presenter','auto')
    if mode in ('pixel_cat_monochrome','pixel_cat','pixel-studio'):mode='cat'
    if mode in ('original','human','talking_head'):mode='source'
    require(mode in ('source','cat','auto'),'choose presenter cat, source or auto')
    video=mode=='source' or (mode=='auto' and bool(source or video_mode))
    raw_style=sb.get('style',{}).get('id')
    style_id=studio.normalize_style(raw_style) if raw_style in studio.STYLES else studio.ID
    is_com=(style_id==studio.COMMERCIAL_ID)
    cfg={'presenter':'source' if (video or is_com) else 'cat','boardPresenter':mode,
         'captionY':sb.get('style',{}).get('caption_y',.735 if is_com else .865),
         'focus':{},'focusAt':{},'hideUntilFocus':[],'sfx':False,'shots':[],'cards':[]}
    if is_com:cfg.update(splitCaptionY=.505,stripPunctuation=True,vocalPolish=True)
    p={'style':style_id,'width':sb.get('width',1080),'height':sb.get('height',1920 if is_com else 1440),
       'frames':n,'fps':F,'captions':[],'effects':[],'events':[],'studio':cfg,
       'media':{},'editMeta':editorial_info(sb),'lufs':sb.get('audio',{}).get('target_lufs',-14 if is_com else -15)}
    if is_com:p['vocalPolish']=True
    if source:p['source']=relative(source,root)
    if voice:p['voice']=relative(voice,root)
    if allow_demo:
        require(not source and not voice,'demo cannot silently ignore supplied media')
        p['test']=True
    assets={k:origin/v for k,v in sb.get('media',{}).items()}
    assets.update(media or {})
    for k,v in assets.items():
        p['media'][k]=relative(v,root);cfg['cards'].append({'clip':k,'label':Path(v).stem[:9]})
    if sb.get('music'):p['music']=relative(origin/sb['music'],root)
    for j,x in enumerate(sb['shots'],1):
        a,b=frame(x['start'],F),frame(x['end'],F)
        kind=ALIAS.get(x['kind'],x['kind'])
        if kind=='ring' and video and x['kind']=='orbit_3d':
            kind='orbit'
        z={'kind':kind,'start':a,'end':b,'edit':{k:x[k] for k in EDIT_KEYS if k in x}}
        if x['kind']=='orbit_3d':z['fromOrbit3D']=True
        z['edit'].setdefault('id',f's{j:02d}')
        hit=x.get('hit_frame',a)
        require(type(hit) is int and a<=hit<b,f'shot {j}: hit_frame must be an absolute frame within [start,end)')
        content=x.get('text','')
        key=x.get('hit_word','')
        silent=x.get('intentional_whitespace',False)
        if content and not silent:z['title']=content
        if x.get('items'):z['lines']=list(x['items'])
        if kind in ['host','ring']:
            g=x.get('gesture','none')
            if g in ('point','palm','thumb','wave','both','type','typing'):
                z.update(action='type' if g=='typing' else g,at=hit)
            elif g in studio.PRESET['gestures']:z['gesture']=g
            elif g not in ('none','rest',''):raise ValueError('unknown gesture '+str(g))
            z.setdefault('gesture','off' if silent or not content or kind=='ring' else 'notes')
        if x.get('zoom'):z['pan']='in'
        if x.get('suspense') and x.get('lead_frames',0)>0:raise ValueError(f'SUSPENSE_SPOILER in shot {j}: reveal must have lead_frames=0')
        if x.get('sourceNote'):z['sourceNote']=x['sourceNote']
        if kind=='reveal':
            ans=x.get('answer') or (str(x['value'])+x.get('unit','') if 'value' in x else key)
            z.update(revealAt=hit,answer=ans,question=x.get('question','答案是'))
            z.pop('title',None)
            if x.get('suspense'):require(ans not in z['question'],'question leaks the answer')
        if kind=='orbit':z['occlusion']=bool(sb.get('mask'))
        if sb.get('mask'):p['mask']=relative(origin/sb['mask'],root)
        for k in ['cameraMove','trackText','cues','badge','wires','label','code','subtitle','clip',
                  'wide','hand','action','pullback','gestureMode','spin','until','offset','landAt','flip',
                  'cards','topic','range','occlusion','wire','framed','crops','hits','lines','hold',
                  'scale','fx','fy','grade','backdrop','outline','slot','pipShape','ringColors','accent',
                  'replacesCaption','callback','kenBurns','lightLeak','player','topStat','bottomStat',
                  'summary','tag','sub','ghost','roomMargin','face','anchor','yRatio','titleY','pipY','pipSize','clipFy','cutoutScale']:
            if k in x:z['gesture' if k=='gestureMode' else k]=x[k]
        if 'media' in x and x['media']:
            require(isinstance(x['media'],list),'shot.media must be local asset names or paths')
            cards=[]
            for asset in x['media']:
                if asset in p['media']:cards.append(asset);continue
                q=(origin/asset).resolve()
                if not q.is_file():
                    if allow_demo:continue
                    raise ValueError('unknown storyboard media '+asset)
                k='asset'+str(len(p['media'])+1)
                p['media'][k]=relative(q,root);cards.append(k)
                cfg['cards'].append({'clip':k,'label':q.stem[:9]})
            if cards:z.setdefault('cards',cards)
            if kind in ('source','screen') and cards:z.setdefault('clip',cards[0])
        if x.get('sfx') and not silent:
            fx=FX.get(x['sfx'],x['sfx'])
            require(fx in KNOWN_FX,'unrecognized effect '+fx)
            p['effects'].append({'type':fx,'at':hit/F,'db':-26})
        if x.get('caption'):
            txt=x['caption'];reveal=bool(x.get('suspense') or kind=='reveal')
            if reveal:
                phrase=z.get('answer') or key
                require(phrase and phrase in txt,f'shot {j}: a suspense answer must have an exact caption match')
                require(txt.count(phrase)==1,f'shot {j}: split repeated reveals into separate cues')
                prefix,tail=txt.split(phrase,1)
                if prefix.strip(' ，。…：:') and a<hit:
                    p['captions'].append([a,hit,prefix.rstrip(' ，。…：:')])
                p['captions'].append([hit,b,phrase+tail])
                key=phrase
            else:p['captions'].append([a,b,txt])
            if key and key in p['captions'][-1][2]:
                k=str(len(p['captions']));cfg['focus'][k]=key;cfg['focusAt'][k]=hit
        if x.get('suspense') and kind not in ('reveal','host','source'):
            raise ValueError('use kind=reveal for an answer carried on a graphic')
        if x.get('suspense') and kind in ('host','source'):
            require(key and key not in content,'do not place a suspense answer in the header')
        cfg['shots'].append(z)
    return p

def bind_video(p,presenter=None):
    """Translate an unbound legacy orbit after media choice. Preserve intentional cat scenes."""
    cfg=p['studio']
    if presenter and 'boardPresenter' in cfg:cfg['boardPresenter']=presenter
    choice=presenter or cfg.get('boardPresenter')
    if choice=='auto':choice='source' if p.get('source') else 'cat'
    if choice:cfg['presenter']=choice
    for z in cfg.get('shots',[]):
        if not z.get('fromOrbit3D'):continue
        if cfg.get('presenter')=='source':
            z['kind']='orbit';z.setdefault('occlusion',bool(p.get('mask')))
        else:z['kind']='ring'

def board(p):
    """A derived view for local_qc.py and the Cutting Room brief, never a second master."""
    F=p['fps'];n=p['frames'];cfg=p.get('studio',{});editor=copy.deepcopy(p.get('editMeta',{}))
    style=editor.setdefault('style',{})
    style['id']=p.get('style',studio.ID)
    style.setdefault('fonts',['PingFang SC','Menlo']);style.setdefault('accent_colors',[cfg.get('theme',{}).get('coral','#d12b2b')])
    style['caption_y']=cfg.get('captionY',.735 if p.get('style')==studio.COMMERCIAL_ID else .88)
    audio=editor.setdefault('audio',{});audio['target_lufs']=p.get('lufs',audio.get('target_lufs',-15))
    audio.setdefault('max_true_peak_dbtp',-1);audio.setdefault('bgm_duck_db',-20)
    g=math.gcd(p['width'],p['height'])
    editor.update(fps=F,duration_sec=round(n/F,6),width=p['width'],height=p['height'],aspect=f"{p['width']//g}:{p['height']//g}",shots=[])
    editor.setdefault('title',cfg.get('headline') or '知识猫双工剪辑')
    editor.setdefault('project','zhishimao-dual-cut')
    editor.setdefault('cuts',[])
    editor.setdefault('require_hook',False)
    ids=set()
    for j,z in enumerate(cfg['shots'],1):
        a,b=z['start'],z['end'];meta0=copy.deepcopy(z.get('edit',{}));sid=meta0.get('id',f's{j:02d}')
        require(isinstance(sid,str) and sid and sid not in ids,'duplicate/invalid shot id')
        ids.add(sid)
        at=meta0.get('hit_frame',z.get('revealAt',z.get('at',(z.get('cues') or [a])[0])))
        require(type(at) is int and a<=at<b,'bad hit frame in '+sid)
        caps=[(k,lo,hi,txt) for k,(lo,hi,txt) in enumerate(p.get('captions',[]),1) if a<=lo<b or lo<=at<hi]
        active=next(((k,lo,hi,txt) for k,lo,hi,txt in caps if lo<=at<hi),caps[0] if caps else (0,a,b,''))
        k,lo,hi,txt=active
        if 'hit_frame' not in meta0 and 'at' not in z and 'revealAt' not in z and 'cues' not in z:
            at=cfg.get('focusAt',{}).get(str(k),max(a,lo))
            at=max(a,min(b-1,at))
        key=meta0.get('hit_word',cfg.get('focus',{}).get(str(k),z.get('answer','')))
        if z['kind']=='reveal':
            require(z['revealAt']==at,'reveal and hit_frame disagree')
            require(z['answer'] not in z.get('question',''),'question leaks answer')
            for _,x,y,label in caps:
                require(z['answer'] not in label or x>=at,'split the reveal into its own SRT cue at the answer frame')
        row=dict(id=sid,kind=z.get('episode',z['kind']),start=a/F,end=b/F,hit_frame=at,hit_word=key,
                 caption=txt,lead_frames=0,gesture=z.get('action',z.get('gesture','none')),text=z.get('title') or z.get('subject') or txt,
                 sourceNote=z.get('sourceNote',''),items=z.get('lines',[]),suspense=z['kind']=='reveal',
                 fullscreen_text=z['kind'] in ('quote','chapter'),zoom=z.get('pan') in ('in','out'))
        row.update({k:meta0[k] for k in EDIT_KEYS if k in meta0})
        row['caption_cues']=[{'index':ci,'start':lo1,'end':hi1,'text':body} for ci,lo1,hi1,body in caps if a<=lo1<b]
        row['motion']={k:z[k] for k in ('start','end','at','until','hand','action','pan','revealAt','muteSfx','flip','pairAt','spin','landAt','scale','grade','backdrop','outline','slot','pipShape','replacesCaption','kenBurns','lightLeak','callback') if k in z}
        for ck in ('scale','grade','backdrop','outline','replacesCaption','callback','kenBurns','badge','tag','title','topStat','bottomStat'):
            if ck in z:row[ck]=z[ck]
        if 'cameraMove' in z:row['motion']['cameraMove']={k:v for k,v in z['cameraMove'].items() if k in ('entry','angle','zoom','shutter','landings')}
        if 'wires' in z:row['motion']['wires']={k:v for k,v in z['wires'].items() if k in ('hits','changeAt','turn','size')}
        if z.get('clip') or z.get('cards'):row['media']=z.get('cards') or [z['clip']]
        if z['kind']=='reveal':row.update(value=z['answer'],text=z.get('question','答案是'),suspense=True)
        if z.get('pan') in ('in','out'):row['zoom']=True
        if not row.get('text') and z['kind'] in ('monitor','link','timeline','code','gallery','assemble','ring','orbit','export','select','montage','runway','lesson','phone','signoff','stack'):
            row['text']=z.get('label') or z.get('badge') or z.get('topic') or z['kind']
        if 'hook_type' not in row and j==1:row['hook_type']=cfg.get('hook','')
        effects=[e for e in p.get('effects',[]) if a<=round(e['at']*F)<b]
        if effects:
            row['sfx']=effects[0]['type'];row['sound_events']=[{'frame':round(e['at']*F),'kind':e['type']} for e in effects]
        editor['shots'].append(row)
    return editor

def validate(p,root,media_required=True):
    q=copy.deepcopy(p)
    if not media_required and not q.get('source') and not q.get('voice'):
        q['test']=True
    q=check(q,root,planning=not media_required)
    if q.get('voice'):
        require(abs(frame(audio_info(q['voice']),q['fps'])-q['frames'])<=1,'voice clock differs; use the matching edited audio')
    if q.get('source'):
        require(frame(meta(q['source'])['duration'],q['fps'])==q['frames'],'video duration differs; align to the actual return or replan')
    for t in q.get('studio',{}).get('shots',[]):
        e=t.get('edit',{})
        lead=e.get('lead_frames',0)
        require(type(lead) is int and lead>=0,'invalid lead_frames')
        if e.get('suspense') and t['kind']=='reveal' and lead:raise ValueError('suspense lead_frames must be zero')
    return q



def apply_return(p,root,base,*,mixed=False,burned=False,new_subs=None,replan=False):
    """A cloud return is already edited. Never apply source keep intervals again."""
    m=meta(base);F=p['fps'];n=frame(m['duration'],F)
    require(m['audio'],'return has no master audio')
    require(abs(audio_info(base)-m['duration'])<=max(.08,2/F),'returned audio and video have different clocks')
    require(abs(m['fps']-F)<.001 and (not m['count'] or abs(m['count']-n)<=1),
            'return FPS differs. Conform the file to the project FPS and verify cut points')
    require(abs(m['width']/m['height']-p['width']/p['height'])<.006,
            'return aspect differs; reframe before overlaying')
    if replan:
        require(new_subs,'--replan needs the edited --subs')
        new=from_subs(base,new_subs,root,fps=F,width=p['width'],height=p['height'],presenter='source')
        # Build new shot marks even when an interior edit preserves the total duration.
        new['editMeta']={k:v for k,v in p.get('editMeta',{}).items() if k in ('title','style','project','audio')}
        for key in ('theme','brand','captionY','fontSize','speed','shutter'):
            if key in p.get('studio',{}):new['studio'][key]=p['studio'][key]
        new['studio']['shots']=studio.build(new)
        if p.get('music') and not mixed:new['music']=p['music']
        p=new
    else:
        require(p['frames']==n,'returned duration differs. Use --replan --subs EDITED.srt; never reuse stale frames')
        if new_subs:
            require(captions(new_subs,F,n)==p.get('captions',[]),'returned subtitles differ. Use --replan --subs EDITED.srt or review the new edit')
    for k in ('test','voice','echo','preserveMix'):p.pop(k,None)
    p['source']=relative(base,root)
    bind_video(p,'source')
    s=p['studio']
    # If a new body is supplied, a mask or camera asset specific to the old actor is invalid.
    if p.get('mask'):raise ValueError('replace the previous matte with one aligned to the returned source before compositing')
    for z in s['shots']:
        if z.get('camera')=='keys' or z.get('kind')=='ring':
            raise ValueError('a cat-only shot is not a compatible base overlay. Use --replan --subs, or change that shot explicitly')
        if z.get('episode') and z['episode'] not in ('audit','jobs','instruction','calc','qa','fix','framegate','metadata','folder','keepDrop','buildTask'):
            raise ValueError('lesson-specific animation may replace footage. Supply an overlay plan or --replan --subs')
    p.pop('original',None)
    if burned:s['subtitles']=False
    if mixed:
        for k in ('music','duck','musicDb'):p.pop(k,None)
        s['sfx']=False;p['effects']=[];p['preserveMix']=True
    p.pop('cuts',None)
    p.setdefault('editMeta',{})['cuts']=[dict(id='return',source_id=base.name,source_start=0,source_end=n/F,edit_start=0,edit_end=n/F,note='剪后主轨，按回片时钟加本地包装')]
    return p

def rough(source,p,root):
    import cut
    edits=p.get('editMeta',{}).get('cuts',[])
    F=p['fps'];n=p['frames']
    if p.get('original'):
        from hand_off import sha
        require(sha(source)==p['original']['sha256'] and F==p['original']['fps'],'original video does not match the approved edit')
    require(edits and len({q.get('source_id') for q in edits})==1,'--raw expects one source and its cuts')
    keep=[];cursor=0
    for q in edits:
        a,b,x,y=[frame(q[k],F) for k in ('source_start','source_end','edit_start','edit_end')]
        require(a>=0 and b>a and x==cursor and b-a==y-x,'--raw needs contiguous, normal-speed edits')
        keep.append([a,b]);cursor=y
    require(cursor==n,'cut length and planned length differ')
    dst=root/'rough.mp4'
    dump(root/'keep.json',{'source':relative(source,root),'fps':F,'keep':keep})
    cut.rough(root/'keep.json',dst)
    return dst

def mark_ids(p):
    for i,z in enumerate(p['studio']['shots'],1):
        z.setdefault('edit',{}).setdefault('id',f's{i:02}')
    return p

def approve_edits(p,proposals):
    """Constrained changes to actual render fields, never grant a model access to file paths."""
    p=copy.deepcopy(p)
    cfg=p['studio'];shots={s['edit']['id']:s for s in cfg['shots']};log=[]
    require(isinstance(proposals,list) and len(proposals)<=max(len(shots)*4,5),'invalid suggestion count')
    seen=set()
    for x in proposals:
        sid,key,value=x['id'],x['field'],x['value']
        require(sid in shots and (sid,key) not in seen,'unknown shot or duplicate patch')
        seen.add((sid,key))
        z=shots[sid];before=copy.deepcopy(z)
        require(isinstance(value,str) and len(value)<=120,'patch must be a short string')
        if key=='action':
            require(z['kind'] in ('host','ring') and not z.get('episode') and value in studio.PRESET['actions'],'unknown action or incompatible hero')
            require(cfg.get('presenter')!='source','cannot set a real presenter gesture')
            z['action']=value
        elif key=='pan':
            require(value in ('none','in','out'),'pan must be in/out/none')
            z['pan']=value;z['edit']['zoom']=value!='none'
        elif key=='hand':
            require(z['kind'] in ('host','ring') and not z.get('episode') and value in ('left','right','both'),'invalid hand choice')
            require(cfg.get('presenter')!='source','cannot set a real presenter hand')
            z['hand']=value
        elif key=='muteSfx':
            require(value=='true','can only mute sound effects')
            z['muteSfx']=True
            p['effects']=[e for e in p.get('effects',[]) if not z['start']<=round(e['at']*p['fps'])<z['end']]
        elif key in ('hit','revealAt'):
            require(value.isdigit() and z['start']<=int(value)<z['end'],'cue must be inside shot')
            hit=int(value);previous=z['edit'].get('hit_frame',z.get('revealAt',z.get('at')))
            if z['kind']=='reveal':
                answer=z['answer']
                matches=[i for i,(a,b,t) in enumerate(p.get('captions',[]),1) if z['start']<=a<z['end'] and answer in t]
                require(len(matches)<=1,'multiple candidate subtitle events')
                if matches:
                    idx=matches[0];r=p['captions'][idx-1];orig=r[0]
                    require(orig==z['revealAt'] and hit<r[1],'answer needs its own caption')
                    if idx>=2 and p['captions'][idx-2][1]==orig and p['captions'][idx-2][0]>=z['start']:
                        p['captions'][idx-2][1]=hit
                    r[0]=hit;cfg.setdefault('focusAt',{})[str(idx)]=hit
                    cfg.setdefault('focus',{})[str(idx)]=answer
                z['revealAt']=hit;z['edit']['lead_frames']=0
                if previous is not None and 'at' in z and z['at']==previous:z['at']=hit
            else:
                require(key=='hit' and z['kind']=='host' and not z.get('episode') and 'at' in z,'choose a gesture or reveal shot with a bound hit')
                require(cfg.get('presenter')!='source','cannot shift a filmed gesture')
                z['at']=hit
            z['edit']['hit_frame']=hit
            for e in p.get('effects',[]):
                if previous is not None and round(e['at']*p['fps'])==previous:e['at']=hit/p['fps']
        elif key=='scale':
            try: sc=float(value)
            except ValueError: raise ValueError('scale must be a number between 0.90 and 1.30')
            require(.90<=sc<=1.30,'scale out of range (0.90..1.30)')
            z['scale']=round(sc,3)
        elif key=='grade':
            require(value in studio.COMMERCIAL_PRESET['grades'],'unknown grade '+value)
            z['grade']=value
        elif key=='replacesCaption':
            require(value in ('true','false'),'replacesCaption must be true or false')
            z['replacesCaption']=(value=='true')
        elif key=='outline':
            require(value in studio.COMMERCIAL_PRESET['outlines'],'unknown outline '+value)
            z['outline']=value
        elif key=='backdrop':
            require(value in studio.COMMERCIAL_PRESET['backdrops'],'unknown backdrop '+value)
            z['backdrop']=value
        else:raise ValueError('patch not permitted: '+str(key))
        log.append({'id':sid,'field':key,'value':value,'reason':x.get('reason',''),'before':before,'after':copy.deepcopy(z)})
    return p,log
