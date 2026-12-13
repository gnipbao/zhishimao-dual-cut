"""Built-in style registry, semantic draft and fail-closed preflight."""
import json,math,re
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
ID='pixel-studio'
COMMERCIAL_ID='commercial-head'
COMMERCIAL_ALIASES=(COMMERCIAL_ID,'commercial-guru')
STYLES=(ID,COMMERCIAL_ID,'commercial-guru')
PRESET=json.loads((ROOT/'assets/pixel-studio.json').read_text(encoding='utf-8'))
COMMERCIAL_PRESET=json.loads((ROOT/'assets/commercial-head.json').read_text(encoding='utf-8'))
def normalize_style(style_id):
    return COMMERCIAL_ID if style_id in COMMERCIAL_ALIASES else style_id
def preset_for(style_id):
    return COMMERCIAL_PRESET if normalize_style(style_id)==COMMERCIAL_ID else PRESET
def script_for(style_id):
    return ROOT/'scripts/styles'/('commercial-head.cjs' if normalize_style(style_id)==COMMERCIAL_ID else 'pixel-studio.cjs')
def tags(txt):
    return re.findall(r'[A-Za-z][A-Za-z0-9_.+/-]*|\d+(?:[.,]\d+)*%?|[\u4e00-\u9fff]',txt)
keys='时间轴 时间线 口误 台词 镜头 原声 口播 画面 素材 视频 配乐 剪辑 卡片 声音 动效 字幕 代码 编程 人物 图片 文件 音乐 照片 文本 软件 片段 功能 速度 效果 返回 价格 数字 实操 原理 地球 月球 电话 光速 雨滴 停顿 拿铁'.split()
def highlight(txt):
    candidates=re.findall('[A-Za-z][A-Za-z0-9_.+-]*|[0-9]+[.,]?[0-9]*[%秒帧倍]?',txt) or [k for k in keys if k in txt]
    return candidates[-1] if candidates else ''
def chunk(txt):
    return re.sub(r'[\s，。！？、；：,.!?…]+$','',txt.strip())[:14]
def build_commercial(p):
    """Elastic commercial live-action talking-head planner derived from 5 human benchmarks."""
    cfg=p.get('studio',{})
    raw=p.get('captions',[])
    H,F=p['frames'],p['fps']
    dur=H/F
    cues=raw or [[0,H,cfg.get('headline','')]]
    # Elastic bin durations: fast opening 0-20s (2.6-3.4s), mid wave 20-60s (4.5-6.0s), calm 60s+ (6.5-9.5s)
    bins=[];starts={}
    for s,b,text in cues:
        t_sec=s/F
        min_span=2.4 if t_sec<12 else (3.4 if t_sec<20 else (4.6 if t_sec<60 else 6.8))
        if not bins or (s-bins[-1][0])>=F*min_span:
            bins.append([s,[]]);starts[s]=[]
        bins[-1][1].append(text);starts[bins[-1][0]].append(s)
    if len(bins)>1 and H-bins[-1][0]<F*1.5:
        tail=bins.pop();starts[bins[-1][0]]+=starts[tail[0]];bins[-1][1].extend(tail[1])
    starts[0]=starts[bins[0][0]];bins[0][0]=0

    cards=[c['clip'] for c in cfg.get('cards',[]) if c.get('clip') and c.get('clip')!='source']
    card_idx=0
    has_mask=bool(p.get('mask'))
    track=[]
    for j,(s,rows) in enumerate(bins):
        b=H if j==len(bins)-1 else bins[j+1][0]
        t0,t1=s/F,b/F
        txt=''.join(rows)
        head=chunk(rows[0])
        kw=highlight(txt) or head[:4]
        in_outro=(dur>=25 and t1>dur-8.0)

        if in_outro:
            # Final 8s clean outro: direct eye contact close-up, zero clutter
            q=dict(kind='cam',start=s,end=b,scale=1.12,grade='warm_bright')
        elif j==0:
            # 0-3s Beat 1: Hero behind-head text (or clean punch-in)
            q=dict(kind='behind_hero' if has_mask else 'cam',start=s,end=b,
                   title=kw[:4] if kw else head[:4],accent='crimson',scale=1.14)
        elif j==1 and t0<5.5:
            # 2-5s Beat 2: Kinetic staircase or crisp punch-in tier jump
            parts=[chunk(r)[:8] for r in rows[:3]]
            if len(parts)>=2:
                q=dict(kind='staircase',start=s,end=b,lines=parts,cues=starts[s][:len(parts)],scale=1.08,replacesCaption=True)
            else:
                q=dict(kind='behind_hero',start=s,end=b,title=kw[:4],accent='gold',scale=1.0)
        elif j==2 and t0<12.5:
            # 5-12s Beat 3: First structural showcase (cutout_stage or pip_focus)
            if card_idx<len(cards):
                q=dict(kind='cutout_stage',start=s,end=b,backdrop='source_blur_dark',outline='solid',
                       slot='broll',clip=cards[card_idx],title=head[:10])
                card_idx+=1
            elif len(rows)>=2:
                q=dict(kind='pip_stack',start=s,end=b,backdrop='source_blur_dark',
                       lines=[chunk(r)[:8] for r in rows[:3]],cues=starts[s][:3])
            else:
                q=dict(kind='pip_focus',start=s,end=b,backdrop='source_blur_dark',pipShape='circle_glow',title=head[:10])
        elif t0>=60.0:
            # 60s+ long-form deceleration: ~75% clean expressive cam + anchor cards every 3-4 bins
            if j%4==0:
                if card_idx<len(cards):
                    q=dict(kind='cutout_stage',start=s,end=b,backdrop='source_blur_dark',outline='solid',
                           slot='broll',clip=cards[card_idx],title=head[:10])
                    card_idx+=1
                else:
                    q=dict(kind='pip_focus',start=s,end=b,backdrop='pure_black',pipShape='circle_glow',title=head[:10])
            else:
                q=dict(kind='cam',start=s,end=b,scale=1.12 if j%2==1 else 1.0)
        else:
            # 12-60s wave alternation: clean cam <-> structured component / split / cutout
            if j%2==1:
                q=dict(kind='cam',start=s,end=b,scale=1.14 if (j//2)%2==0 else 1.0,lightLeak=(j%4==1))
            elif card_idx<len(cards) and (b-s)/F<=4.5 and j%4==0:
                q=dict(kind='split',start=s,end=b,clip=cards[card_idx],kenBurns=True)
                card_idx+=1
            elif card_idx<len(cards):
                q=dict(kind='cutout_stage',start=s,end=b,backdrop='source_blur_dark',outline='dashed' if j%4==2 else 'solid',
                       slot='broll',clip=cards[card_idx],title=head[:10])
                card_idx+=1
            elif re.search('第一|第二|第三|三个|步骤|几点',txt) and len(rows)>=2:
                q=dict(kind='pip_stack',start=s,end=b,backdrop='source_blur_dark',
                       lines=[chunk(r)[:8] for r in rows[:3]],cues=starts[s][:3])
            elif re.search('为什么|难道|其实|[?？]',txt):
                q=dict(kind='pip_focus',start=s,end=b,backdrop='source_blur_dark',pipShape='circle_dashed',title=head[:10])
            else:
                q=dict(kind='behind_hero',start=s,end=b,title=kw[:4],accent='gold' if j%4==0 else 'crimson',scale=1.06)
        track.append(q)
    return track

def build(p):
    if normalize_style(p.get('style'))==COMMERCIAL_ID:
        return build_commercial(p)
    cfg=p.get('studio',{})
    raw=p.get('captions',[])
    H,F=p['frames'],p['fps']
    cues=raw or [[0,H,cfg.get('headline','')]]
    bins=[];starts={row[0]:[] for row in cues}
    for i,(s,b,text) in enumerate(cues):
        if not bins or s-bins[-1][0]>=F*2.6:bins.append([s,[]])
        bins[-1][1].append(text);starts[bins[-1][0]].append(s)
    if len(bins)>1 and H-bins[-1][0]<F*1.25:
        tail=bins.pop();starts[bins[-1][0]]+=starts[tail[0]];bins[-1][1].extend(tail[1])
    starts[0]=starts[bins[0][0]];bins[0][0]=0
    track=[];isvideo=bool(p.get('source'))
    for j,(s,rows) in enumerate(bins):
        b=H if j==len(bins)-1 else bins[j+1][0];txt=''.join(rows)
        head=chunk(rows[0])
        k='source' if isvideo else 'host';gesture='notes'
        if re.search('连线|对应关系|连接代码|时长变化|代码联动',txt):k='link'
        elif re.search('剪辑软件|飞入轨道|飞进轨道|拆层|倾转|倾斜转动|素材飞入|编辑器',txt):k='monitor'
        elif j==0 and re.search('剪辑|视频|动效|素材|剪片',txt):k='monitor'
        elif re.search('环绕|绕着|绕一圈|三维卡片|3D卡片',txt,re.I) and not isvideo:k='ring'
        elif re.search('环绕|绕着|绕一圈|旋转|三维|3D',txt) and isvideo and p.get('mask'):k='orbit'
        elif re.search('时间轴|时间线|一一对应|对应关系',txt):k='link' if re.search('对应|文本|代码',txt) else 'timeline'
        elif re.search('代码|脚本|函数|Python|编程|XML|终端',txt,re.I):k='code'
        elif re.search('素材|照片|图片|片段|相册',txt):k='phone' if re.search('手机|相册',txt) else 'gallery'
        elif re.search('混剪|蒙太奇|挑选|选取',txt):k='select'
        elif re.search('导出|渲染|\\.mp4',txt):k='export'
        elif re.search('声音|音乐|配乐|BGM|听好',txt,re.I):k='host';gesture='equalizer'
        elif re.search('为什么|怎么|[?？]',txt):k='host';gesture='ask'
        elif re.search('步骤|第一|第二|流程',txt) and len(rows)>=2:k='list'
        elif j%3==1 and len(rows)>1:k='quote'
        elif j%3==2:k='host';gesture='badges'
        elif j%3==0 and cfg.get('presenter','cat')=='cat':k='host';gesture='notes'
        if track and track[-1]['kind']==k and k not in ('source','host'):k='source' if isvideo else 'host'
        q=dict(kind=k,start=s,end=b,title=head,lines=list(map(chunk,rows))[:4])
        if k=='host':q['gesture']=gesture
        if k in ('quote','list') or (k=='host' and gesture in ('steps','badges','ask')):q['cues']=starts[s][:len(q['lines'])]
        if k=='monitor':
            q['title']=cfg.get('headline') or head
            q['cameraMove']=dict(entry='edge' if re.search('飞|穿|冲',txt) else 'library',connections=28,shutter=.54)
        if k=='link':
            q['wires']=dict(size=1.06,turn=bool(re.search('翻|旋转',txt)))
        if k=='host' and not isvideo and cfg.get('presenter','cat')=='cat':
            if re.search('两只手|双手|摊手',txt):q['action']='both'
            elif re.search('打字|敲键盘',txt):q['action']='type'
            elif re.search('点赞|拇指',txt):q['action']='thumb'
            elif re.search('招手|挥手',txt):q['action']='wave'
            elif re.search('举手|抬手|指向|注意|记住|先看|第一|重点',txt):q['action']='point'
            elif re.search('展示|看看|给你看',txt):q['action']='palm'
            if 'action' in q and q['action'] not in ('both','type'):q['hand']='right' if '画面右' in txt else 'left'
        if k=='code' and track and track[-1]['kind']=='timeline':q['flip']=True
        if k=='quote':q['title']=head
        track.append(q)
    return track
def require(ok,why):
    if not ok:raise ValueError('pixel-studio: '+why)
def number(x):return type(x) in (int,float) and math.isfinite(x)
def validate_motion(s,a,b):
    def marks(l,count,low=a,high=b):
        return isinstance(l,list) and len(l)==count and all(type(t) is int and low<=t<high for t in l) and l==sorted(set(l))
    camera=s.get('cameraMove')
    if camera is not None:
        require(s['kind']=='monitor' and isinstance(camera,dict),'cameraMove belongs to monitor')
        require(camera.get('entry','library') in ('edge','library'),'entry must be edge or library')
        for field,lo,hi in [('angle',.6,1.1),('zoom',.65,1.25),('shutter',0,1)]:
            v=camera.get(field,1)
            require(number(v) and lo<=v<=hi,'camera setting out of bounds: '+field)
        n=camera.get('connections',28)
        require(type(n) is int and 0<=n<=64,'connection count out of range')
        if 'featureCells' in camera:
            ids=camera['featureCells']
            require(isinstance(ids,list) and len(ids)==4 and all(type(item) is int and 0<=item<8 for item in ids) and len(set(ids))==4,'use four distinct zero-based video clip indices')
        if 'landings' in camera:require(marks(camera['landings'],4,4,50),'four increasing internal monitor ticks, from 4 to 49')
        if 'sequence' in camera:
            q=camera['sequence']
            require(isinstance(q,list) and q and all(type(t) is int and 0<=t<36 for t in q),'viewer sequence uses nonnegative indices')
    if 'trackText' in s:require(isinstance(s['trackText'],list) and s['trackText'] and all(isinstance(t,str) and t for t in s['trackText']),'empty trackText')
    if 'landAt' in s:require(s['kind']=='assemble' and marks(s['landAt'],6),'landAt must be six valid global frames for assemble')
    if 'pairAt' in s:require(s.get('topic')=='tracks' and type(s['pairAt']) is int and s['cues'][6]<s['pairAt']<b-22,'pairAt must follow the assembled tracks')
    if 'wires' in s:
        start=s.get('pairAt',a);w=s['wires']
        require((s['kind']=='link' or 'pairAt' in s) and isinstance(w,dict),'wires belongs to link or paired tracks')
        require(type(w.get('turn',False)) is bool,'wires.turn must be boolean')
        require(number(w.get('size',1)) and .6<=w.get('size',1)<=1.7,'invalid wire diameter')
        if 'names' in w:require(isinstance(w['names'],list) and len(w['names'])==5 and all(isinstance(q,str) and 0<len(q)<=16 for q in w['names']),'five short label texts required')
        lengths=w.get('lengths',[2.3,1.9,2]);target=w.get('changeTo',3.5)
        require(isinstance(lengths,list) and len(lengths)==3 and all(number(q) and .7<=q<=5 for q in [*lengths,target]) and max(lengths[0],target)+sum(lengths[1:])<=8,'video durations do not fit 8-second ruler')
        if 'hits' in w:
            hits=w['hits']
            require(isinstance(hits,list) and len(hits)==5 and all(type(q) is int and start<=q<b for q in hits),'one global wire start per owner')
        if 'changeAt' in w:require(type(w['changeAt']) is int and start<=w['changeAt']<b,'changeAt outside shot')
def prepare_commercial(p,planning=False):
    require(p['height']>=p['width'],'commercial-head expects a vertical canvas (9:16 or 3:4)')
    require(not p.get('customCaptions'),'use studio.subtitles instead of customCaptions')
    cfg=p.setdefault('studio',{})
    require(isinstance(cfg,dict),'studio must be an object')
    options={**COMMERCIAL_PRESET['settings'],**cfg}
    require(isinstance(options.get('brand',''),str),'brand must be text')
    require(number(options.get('fontSize',56)) and 24<=options.get('fontSize',56)<=92,'fontSize outside supported limits')
    require(all(isinstance(options[q],bool) for q in ('subtitles','sfx')),'sfx and subtitles need booleans')
    require(number(options['captionY']) and .15<=options['captionY']<=.92,'captionY outside safe range')
    require(number(options.get('splitCaptionY',.505)) and .35<=options.get('splitCaptionY',.505)<=.65,'splitCaptionY outside safe range')
    theme={**COMMERCIAL_PRESET['theme'],**cfg.get('theme',{})}
    options['theme']=theme
    track=cfg['shots'] if 'shots' in cfg else build_commercial(p)
    require(isinstance(track,list) and len(track),'no shots')
    cursor=0;n=p['frames'];F=p['fps']
    for k,v in cfg.get('focus',{}).items():
        require(str(k).isdigit() and 1<=int(k)<=len(p.get('captions',[])) and isinstance(v,str) and v in p['captions'][int(k)-1][2],'keyword not found in caption '+str(k))
    options['focus']={str(j):cfg.get('focus',{}).get(str(j),highlight(t)) for j,(_,_,t) in enumerate(p.get('captions',[]),1)}
    gated=cfg.get('focusAt',{})
    require(isinstance(gated,dict),'focusAt must be a caption-index map')
    for j,v in gated.items():
        require(str(j).isdigit() and 1<=int(j)<=len(p.get('captions',[])),'unknown focusAt caption')
        a0,b0,_=p['captions'][int(j)-1]
        require(type(v) is int and a0<=v<b0 and options['focus'].get(str(j)),'focusAt outside caption or missing keyword')
    hidden=cfg.get('hideUntilFocus',[])
    require(isinstance(hidden,list) and all(type(j) is int and str(j) in gated for j in hidden),'hideUntilFocus expects indices with focusAt')
    pool={'source'} if p.get('source') or planning else set()
    pool.update(p.get('media',{}))
    for j,s in enumerate(track):
        require(isinstance(s,dict),'shot must be object')
        k=s.get('kind','cam');a=s.get('start');b=s.get('end')
        require(k in COMMERCIAL_PRESET['kinds'],'unrecognized commercial-head shot '+str(k))
        require(type(a)==type(b)==int and cursor==a<b<=n,'gap, overlap or invalid cut at shot '+str(j+1))
        cursor=b
        if 'scale' in s:require(number(s['scale']) and .85<=s['scale']<=1.35,'scale out of range (0.85..1.35)')
        if 'fx' in s:require(number(s['fx']) and 0<=s['fx']<=1,'fx must be 0..1')
        if 'fy' in s:require(number(s['fy']) and 0<=s['fy']<=1,'fy must be 0..1')
        if 'grade' in s:require(s['grade'] in COMMERCIAL_PRESET['grades'],'unknown grade '+str(s['grade']))
        if 'backdrop' in s:require(s['backdrop'] in COMMERCIAL_PRESET['backdrops'],'unknown backdrop '+str(s['backdrop']))
        if 'slot' in s:require(s['slot'] in COMMERCIAL_PRESET['slots'],'unknown cutout_stage slot '+str(s['slot']))
        if 'pipShape' in s:require(s['pipShape'] in COMMERCIAL_PRESET['pipShapes'],'unknown pipShape '+str(s['pipShape']))
        if 'outline' in s:require(s['outline'] in COMMERCIAL_PRESET['outlines'],'unknown outline '+str(s['outline']))
        if 'clip' in s:require(s['clip'] in pool,'unknown clip '+str(s['clip']))
        if 'cards' in s:require(isinstance(s['cards'],list) and all(z in pool for z in s['cards']),'unknown shot media')
        if 'cues' in s:require(isinstance(s['cues'],list) and all(type(z)==int and a<=z<b for z in s['cues']) and sorted(s['cues'])==s['cues'],'cues must be ordered within shot')
        if k=='reveal':
            require(type(s.get('revealAt')) is int and a<=s['revealAt']<b and isinstance(s.get('answer'),str) and s['answer'].strip(),'reveal needs answer and revealAt')
    require(cursor==n,'last shot must finish on the last out point')
    cards=cfg.get('cards',[])
    for c in cards:
        require(isinstance(c,dict) and c.get('clip') in pool and number(c.get('at',0)) and c.get('at',0)>=0,'invalid card media or time')
    options['shots']=track;p['studio']=options
    if 'vocalPolish' not in p and options.get('vocalPolish',True):
        p['vocalPolish']=True
    if 'lufs' not in p:
        p['lufs']=options.get('lufs',-14)
    if options['sfx']:
        fx=list(p.get('effects',[]));before=-100
        def add(at,kind,db):
            nonlocal before
            if at<=.06 or at>=n/F-.1 or at-before<.45 or any(abs(e['at']-at)<.28 for e in fx):return
            fx.append(dict(at=round(at,5),type=kind,db=db));before=at
        for s in track:
            if s.get('muteSfx'):continue
            k=s['kind'];a=s['start']/F
            if k in ('behind_hero','dual_stat'):add(a+.04,'impact',-24)
            elif k in ('cutout_stage','person_front','split','pip_focus','pip_stack','broll_blur','orbit','collage'):add(a+.05,'sweep',-28)
            for hit in s.get('cues',[])[:3]:add(hit/F,'tick',-27)
        p['effects']=sorted(fx,key=lambda e:e['at'])

def prepare(p,planning=False):
    if not p.get('style'):return
    p['style']=normalize_style(p['style'])
    if p['style']==COMMERCIAL_ID:
        return prepare_commercial(p,planning=planning)
    require(p['style']==ID,'unknown style id')
    require(p['height']>=p['width'],'vertical style: choose a 3:4 or 9:16 output canvas. Keep landscape source as a screen card.')
    require(not p.get('customCaptions'),'use studio.subtitles instead of customCaptions')
    cfg=p.setdefault('studio',{})
    require(isinstance(cfg,dict),'studio must be an object')
    options={**PRESET['settings'],**cfg}
    require(isinstance(options.get('brand',''),str),'brand must be text')
    require(number(options.get('fontSize',56)) and 21<=options.get('fontSize',56)<=85,'fontSize outside supported limits')
    require(all(isinstance(options[q],bool) for q in ('subtitles','sfx')),'sfx and subtitles need booleans')
    require(options['presenter'] in ('cat','source','auto'),'presenter should be cat, auto or source')
    require(number(options['speed']) and .5<=options['speed']<=2,'speed outside 0.5–2')
    require(number(options['captionY']) and .12<=options['captionY']<=.95,'captionY outside safe range')
    require(isinstance(cfg.get('theme',{}),dict),'theme must be an object')
    theme={**PRESET['theme'],**cfg.get('theme',{})}
    for k,v in theme.items():
        if k in ('studio','paper','neon'):
            require(isinstance(v,list) and len(v)==(2 if k=='studio' else 3),'invalid gradient '+k)
        for col in (v if isinstance(v,list) else [v]):
            require(isinstance(col,str) and re.fullmatch(r'#[\da-fA-F]{6}',col),'invalid color')
    options['theme']=theme
    require(type(options.get('captionFade',0)) is int and 0<=options.get('captionFade',0)<=8,'captionFade expects 0..8 frames')
    require(number(options.get('shutter')) and 0<=options['shutter']<=1,'shutter is a 0..1 fraction of the frame')
    track=cfg['shots'] if 'shots' in cfg else build(p)
    require(isinstance(track,list) and len(track),'no shots')
    cursor=0;n=p['frames'];F=p['fps']
    require(isinstance(cfg.get('focus',{}),dict),'focus maps subtitle numbers (1-based) to keywords')
    for k,v in cfg.get('focus',{}).items():
        require(str(k).isdigit() and 1<=int(k)<=len(p.get('captions',[])) and isinstance(v,str) and v in p['captions'][int(k)-1][2],'keyword not found in caption '+str(k))
    options['focus']={str(j):cfg.get('focus',{}).get(str(j),highlight(t)) for j,(_,_,t) in enumerate(p.get('captions',[]),1)}
    gated=cfg.get('focusAt',{})
    require(isinstance(gated,dict),'focusAt must be a caption-index map')
    for j,v in gated.items():
        require(str(j).isdigit() and 1<=int(j)<=len(p.get('captions',[])),'unknown focusAt caption')
        a0,b0,_=p['captions'][int(j)-1]
        require(type(v) is int and a0<=v<b0 and options['focus'].get(str(j)),'focusAt outside caption or missing keyword')
    hidden=cfg.get('hideUntilFocus',[])
    require(isinstance(hidden,list) and all(type(j) is int and str(j) in gated for j in hidden),'hideUntilFocus expects indices with focusAt')
    pool={'source'} if p.get('source') or planning else set()
    pool.update(p.get('media',{}))
    for j,s in enumerate(track):
        require(isinstance(s,dict),'shot must be object')
        k=s.get('kind');a=s.get('start');b=s.get('end')
        require(k in PRESET['kinds'],'unrecognized shot '+str(k))
        require(type(a)==type(b)==int and cursor==a<b<=n,'gap, overlap or invalid cut at shot '+str(j+1))
        cursor=b
        require(s.get('gesture','off') in PRESET['gestures'],'unknown gesture')
        require(s.get('action','rest') in PRESET['actions'],'unknown host action')
        require(s.get('hand','left') in ('left','right','both'),'hand must be screen-left, right or both')
        for flag in ('ready','hold','flip'):
            require(type(s.get(flag,False)) is bool,'non-boolean '+flag)
        for key in ('at','until'):
            if key in s:require(type(s[key]) is int and a<=s[key]<b,'gesture timing outside shot')
        if 'at' in s and 'until' in s:require(s['at']<s['until'],'at must be before until')
        for key in ('spin','leadLine'):
            if key in s:
                pair=s[key]
                require(isinstance(pair,list) and len(pair)==2 and all(type(z) is int for z in pair) and 0<=pair[0]<pair[1]<=n and pair[0]<b and pair[1]>a,key+' must overlap the shot and span two distinct frame numbers')
        if 'camera' in s:require(k=='host' and s['camera']=='keys' and options['presenter']=='cat' and s.get('action','type')=='type','camera keys is a typing cat insert')
        if 'floating' in s:require(isinstance(s['floating'],str) and 0<len(s['floating'])<=20,'floating label must be 1..20 chars')
        if k=='lesson':
            topic=s.get('topic')
            require(isinstance(topic,str) and topic in PRESET['lessons'],'unknown lesson topic')
            points=s.get('cues',[])
            require(isinstance(points,list) and len(points)==PRESET['lessons'][topic] and all(type(q) is int for q in points) and points==sorted(set(points)),'lesson needs ordered distinct absolute cue frames for '+topic)
            if topic in ('mapping','question'):
                rr=s.get('range',[3,6,5])
                require(isinstance(rr,list) and len(rr)==3 and all(type(z) is int for z in rr) and 0<rr[0]<rr[2]<rr[1]<=12,'range is [in,out,word] in whole seconds, with a visible word inside')
            if topic=='rotation':
                duration=s.get('turnFrames',12);lead=s.get('pre',7)
                require(type(duration)==type(lead)==int and 3<=duration<=90 and 1<=lead<duration and points[8]-lead==points[7] and points[7]+duration<points[9],'rotation timing inconsistent with cue, pre or turnFrames')
            if topic=='retake':
                lv=s.get('lines',[])
                require(isinstance(lv,list) and len(lv)==2 and all(isinstance(l,str) and l for l in lv) and s.get('label') and s['label'] in lv[1],'two phrases and exact focus in second phrase required')
        if k=='ring':
            require(options['presenter']!='source','ring is a voxel host. Use orbit with a real video.')
            require(not s.get('episode'),'choose either ring or an episode')
        if k=='reveal':
            require(type(s.get('revealAt')) is int and a<=s['revealAt']<b and isinstance(s.get('answer'),str) and s['answer'].strip(),'reveal needs answer and revealAt in shot')
            require(isinstance(s.get('question',''),str),'question must be text')
            if any(c.isdigit() for c in s['answer']):require(isinstance(s.get('sourceNote'),str) and s['sourceNote'].strip(),'add a sourceNote for numbers')
        if 'episode' in s:
            require(k=='host' and isinstance(s.get('episode'),str) and s['episode'] in 'opener revealError change team jobs metadata engine trouble layers typography music hooks twobeat dotline folder keepDrop buildTask instruction qa audit fix calc framegate threeChecks checkpoint oneLine exitCat ring'.split(),'invalid episode handler')
        validate_motion(s,a,b)
        if k in ('source','orbit') or (k=='host' and options['presenter']=='source'):require(p.get('source') or planning,'shot requires video')
        if k=='orbit' and s.get('occlusion',True):require(p.get('mask'),'orbit requires a synced mask; use occlusion:false for foreground only')
        if k=='screen':require(s.get('clip') in pool,'screen needs a local clip key')
        if 'clip' in s:require(s['clip'] in pool,'unknown clip')
        if 'count' in s:require(type(s['count'])==int and 2<=s['count']<=11,'count is 2–11 cards')
        if 'choices' in s:require(isinstance(s['choices'],list) and 0<len(s['choices'])<=5 and all(type(q)==int and 0<=q<15 for q in s['choices']),'choices are cell indexes 0..14')
        if 'offset' in s:require(type(s['offset'])==int and s['offset']>=0,'offset is a nonnegative frame number')
        if 'code' in s:require(isinstance(s['code'],list) and 1<=len(s['code'])<=10 and all(isinstance(l,str) for l in s['code']),'code must be 1..10 non-executable strings')
        if 'zoom' in s:require(number(s['zoom']) and .6<=s['zoom']<=1.25,'zoom out of range')
        if 'topY' in s:require(number(s['topY']) and 55<=s['topY']<=350,'topY out of range')
        if 'framed' in s:require(s['framed'] in ('open','close','hold'),'framed should be open, close or hold')
        if k=='source' and s.get('clip') and s['clip']!='source':
            f=Path(p['media'][s['clip']])
            if f.suffix.lower() not in ('.jpg','.jpeg','.png','.webp','.bmp') and not s.get('hold'):
                from cut import meta
                require(s.get('offset',0)+b-a<=round(meta(f)['duration']*F),'external clip shorter than shot; use hold or trim')
        if 'lines' in s:require(isinstance(s['lines'],list) and all(isinstance(l,str) for l in s['lines']),'lines must be strings')
        if 'crops' in s:
            for crop in s['crops']:require(len(crop)==4 and all(number(z) and 0<=z<=1 for z in crop) and crop[2]>0 and crop[3]>0 and crop[0]+crop[2]<=1.001 and crop[1]+crop[3]<=1.001,'invalid normalized crop')
        for key in ('cues','hits'):
            if key in s:require(isinstance(s[key],list) and all(type(z)==int and a<=z<b for z in s[key]) and sorted(s[key])==s[key],'cue must be ordered and within shot')
        if 'cards' in s:require(isinstance(s['cards'],list) and all(z in pool for z in s['cards']),'unknown shot media')
        for arg in ('title','label','badge','strike','name','subtitle'):
            if arg in s:require(isinstance(s[arg],str),'field '+arg+' must be text')
    require(cursor==n,'last shot must finish on the last out point')
    cards=cfg.get('cards',[])
    require(isinstance(cards,list) and len(cards)<=36,'cards must be an array of at most 36 entries')
    for c in cards:
        require(isinstance(c,dict) and c.get('clip') in pool and number(c.get('at',0)) and c.get('at',0)>=0 and isinstance(c.get('label',''),str),'invalid card media, label or time')
        if 'fy' in c:require(number(c['fy']) and 0<=c['fy']<=1,'card fy must be in 0..1')
    options['shots']=track;p['studio']=options
    if options['sfx']:
        # Avoid layering generated clicks over custom cues or supplied effects.
        fx=list(p.get('effects',[]));before=-100
        def add(at,kind,db):
            nonlocal before
            if at<=.06 or at>=n/F-.1 or at-before<.29 or any(abs(e['at']-at)<.20 for e in fx):return
            fx.append(dict(at=round(at,5),type=kind,db=db));before=at
        for s in track:
            if s.get('muteSfx'):continue
            k=s['kind'];a=s['start']/F;b=s['end']/F
            if k in ('chapter','monitor','export','orbit','phone','runway','assemble','gallery','select','screen','compare','link','stack'):
                add(a+.08 if b-a>.16 else a,'sweep' if k in ('monitor','runway','phone','screen','stack') else 'impact' if k=='chapter' else 'paper',-23 if k=='chapter' else -27)
            for hit in s.get('hits',s.get('cues',[]))[:5]:add(hit/F,'tick',-25)
        p['effects']=sorted(fx,key=lambda e:e['at'])
def motion(p,voice):
    if p.get('style')!=ID:return
    import numpy as np
    levels=[]
    for i in range(p['frames']):
        sl=voice[round(48000*i/p['fps']):round(48000*(i+1)/p['fps'])]
        levels.append(float(np.sqrt((sl*sl).mean())))
    z=np.array(levels);floor=min(.036,float(np.percentile(z,15))*.96)
    p['mouth']=list(np.round(np.clip((z-floor)/max(.018,np.percentile(z,93)-floor),0,1)**.72,3))
