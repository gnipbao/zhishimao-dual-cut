"""Renoise is an external hand-off. No HTTP, credentials, implicit upload or charge here."""
from __future__ import annotations
import hashlib,re,copy
from pathlib import Path
from bridge import dump,require,frame
from cutting_room_brief import compile_brief

def sha(path):
    h=hashlib.sha256()
    with open(path,'rb') as f:
        for b in iter(lambda:f.read(1048576),b''):h.update(b)
    return h.hexdigest()

def validate_cuts(sb):
    ids=set();last=0; F=sb['fps']
    for i,c in enumerate(sb.get('cuts',[])):
        uid=c.get('id',i);require(uid not in ids,'duplicate source cut ID');ids.add(uid)
        a,b,x,y=[frame(c[k],F) for k in ('source_start','source_end','edit_start','edit_end')]
        require(0<=a<b and x==last and y>x,'review the main cut clock: '+str(uid))
        require(abs((b-a)-(y-x))<=1,'speed changes require a time map before handoff')
        last=y
    if ids:require(last==frame(sb['duration_sec'],F),'cuts do not cover the project')

def export(root,plan,board,style,materials=None):
    """Compile an editorial brief plus a separate clean-master request to avoid double mixing."""
    validate_cuts(board)
    full=copy.deepcopy(board)
    refs=materials or {}
    for k,v in refs.items():
        require(re.fullmatch(r'[\w .-]{1,48}',k) and re.fullmatch(r'@?(material|task):[1-9][0-9]*',v),
                'use --material local_label=material:ID or task:ID with a real asset')
    def mapped(k):
        if k in refs:return '@'+refs[k].lstrip('@')
        return Path(k).name
    for c in full.get('cuts',[]):c['source_id']=mapped(str(c.get('source_id','主轨')))
    ms=[(k,mapped(k)) for k in refs]
    text,summary,_=compile_brief(full,style,ms)
    (root/'edit-notes.txt').write_text(text+'\n',encoding='utf8')
    lines=[f"《{full.get('title','口播剪辑')}》  /  只交付粗剪",
           f"画幅 {board['aspect']}，{board['width']}×{board['height']}，{board['fps']} fps，目标 {board['duration_sec']:.3f} 秒。",
           "保留现有版本，另存新版。主讲同期声全程连续，补镜静音。只按已确认的删留表剪口误、重复和找词空隙，保留反问和揭晓前的停顿。",
           "字幕、画面字、转场包装、配乐和音效交给本地精修。请勿烧字，不生成额外素材。返回干净画面和主声，另交剪后 SRT 或词时表。"]
    if ms:lines+=['','已提供的素材']+[f'{a}  {b}' for a,b in ms]
    cuts=full.get('cuts',[])
    if cuts:
        lines+=['','主轨删留表  /  秒，含入不含出']
        for c in cuts:
            lines.append(f"{c['source_id']}  [{c['source_start']:.4f}, {c['source_end']:.4f}) → [{c['edit_start']:.4f}, {c['edit_end']:.4f})  {c.get('note','')}")
    else:lines+=['','没有指定删切区间。保持原时钟，若需改总长先返回建议。']
    for c in board['shots']:
        if c.get('suspense'):lines.append(f"保护 {c['hit_frame']/board['fps']:.3f} 秒处的「{c['hit_word']}」，不要提前出现。")
        if c.get('broll_note'):lines.append(f"{c['start']:.3f}–{c['end']:.3f} 秒  {c['broll_note']}")
    # The manifest is an instruction for a host, not a claim that a particular MCP is available.
    brief='\n'.join(lines)+'\n'
    (root/'cutting-room-brief.txt').write_text(brief,encoding='utf8')
    missing=sorted(set(c.get('source_id','') for c in cuts if not re.fullmatch('@(material|task):[0-9]+',c.get('source_id',''))))
    export={'stage':'prepared_only','submitted':False,'charged_by_this_script':False,
            'local_only':bool(plan.get('test') or (plan.get('voice') and not plan.get('source'))),
            'project':board.get('project',''),'expected_frames':plan['frames'],'fps':plan['fps'],
            'needs_asset_binding':not bool(ms) or bool(missing),'unbound_sources':missing,
            'bindings':dict(ms),'purpose':'clean_master','brief_hash':sha(root/'cutting-room-brief.txt'),
            'host_request':{'brief':brief.strip(),'summary':'仅剪主轨，交付带同期声的无字版本。'},
            'master_audio':'production','return_step':'receive','route':'MCP if supported and authorized, otherwise use the same brief in the editor',
            'note':'核对当次工具参数、真实素材、授权和费用。纯旁白项目要先提供可剪画面。'}
    dump(root/'renoise-handoff.json',export)
    return export

