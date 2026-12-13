#!/usr/bin/env python3
"""Local initial QC engine for zhishimao-dual-cut.

Checks storyboard.json against the 10 cheesy-trap rules + Nine-Hat timing laws,
and optionally inspects a rendered MP4 via ffprobe/ffmpeg (resolution, fps,
EBU R128 loudness, true peak, and hit-frame contact stills).
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

VALID_HOOKS = {
    "contrast",
    "debunk",
    "micro_to_macro",
    "price_flip",
    "blank_reveal",
    "doc_zoom",
}
NON_CARD_KINDS = {"host", "source", "broll", "whitespace", "cam", "staircase"}
METRIC_KINDS = {"number_roll", "metric", "counter", "dual_stat"}
PRESENTER_VISIBLE_KINDS = {
    "host", "source", "cam", "behind_hero", "person_front", "cutout_stage",
    "split", "pip_focus", "pip_stack", "dual_stat", "staircase", "orbit", "reveal",
}
SPEAKERLESS_BROLL_KINDS = {"broll", "broll_blur", "collage", "montage", "gallery", "screen"}
WATERMARK_RE = re.compile(r"(?:CC\s*BY(?:-[A-Z0-9]+)*|CC0|Unsplash|Wikimedia|Shutterstock|Getty\s*Images)", re.I)
PUNCT_NOISE_RE = re.compile(r"[，。、；]$|[，。、；]\s*\S")


def display_width(text: str) -> int:
    width = 0
    for ch in text:
        width += 2 if ord(ch) > 127 else 1
    return width


def add_finding(
    findings: list[dict[str, Any]],
    severity: str,
    rule_id: str,
    message: str,
    *,
    shot_id: str | None = None,
    time_sec: float | None = None,
    frame: int | None = None,
    fix_hint: str = "",
) -> None:
    findings.append(
        {
            "severity": severity,
            "rule_id": rule_id,
            "shot_id": shot_id,
            "time_sec": round(time_sec, 3) if time_sec is not None else None,
            "frame": frame,
            "message": message,
            "fix_hint": fix_hint,
        }
    )


def check_storyboard(sb: dict[str, Any]) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    findings: list[dict[str, Any]] = []
    fps = float(sb.get("fps", 30))
    duration_sec = float(sb.get("duration_sec", 0))
    style = sb.get("style", {})
    shots = sb.get("shots", [])
    cuts = sb.get("cuts", [])

    # 1. Visual system constraints (fonts <= 2, accent_colors <= 1)
    fonts = style.get("fonts", [])
    if len(fonts) > 2:
        add_finding(
            findings,
            "error",
            "STYLE_FONT_LIMIT",
            f"全片定义了 {len(fonts)} 种字体（{fonts}），超过高级感上限 2 种。",
            fix_hint="保留 1 种正文字体和 1 种标题/代码强调字体。",
        )

    accents = style.get("accent_colors", [])
    if len(accents) > 1:
        add_finding(
            findings,
            "error",
            "STYLE_ACCENT_LIMIT",
            f"全片定义了 {len(accents)} 个强调色（{accents}），超过上限 1 个。",
            fix_hint="只保留 1 个品牌强调色（如瑞士红 #D12B2B）。",
        )

    if not shots:
        add_finding(
            findings,
            "error",
            "EMPTY_STORYBOARD",
            "storyboard.json 中没有 shots 分镜列表。",
            fix_hint="按 templates/storyboard.template.json 补充完整分镜。",
        )
        return findings, {"fps": fps, "shot_count": 0}

    # Interior cut points on edit timeline
    cut_boundaries = sorted(
        {
            float(c["edit_start"])
            for c in cuts
            if isinstance(c, dict) and float(c.get("edit_start", 0)) > 0.01
        }
    )

    # 2. First 3 seconds hook check
    early_shots = [s for s in shots if float(s.get("start", 999)) < 3.0]
    has_hook = any(
        s.get("hook_type") in VALID_HOOKS and not s.get("intentional_whitespace")
        for s in early_shots
    )
    if not has_hook:
        add_finding(
            findings,
            "error" if sb.get("require_hook",True) else "warn",
            "HOOK_MISSING",
            "前 3 秒未标注开场类型，请检查开场剪法是否合适。",
            time_sec=0.0,
            frame=0,
            fix_hint="在开头 3 秒内设置一个强钩子镜头并标注 hook_type。",
        )

    # 3. Shot-by-shot validation
    is_commercial = (
        style.get("id") in ("commercial-head", "commercial-guru")
        or style.get("mode") in ("commercial-head", "commercial-guru")
        or sb.get("style_id") in ("commercial-head", "commercial-guru")
        or bool(style.get("commercial_gates"))
    )
    width = int(sb.get("width", 1080) or 1080)
    height = int(sb.get("height", 1920) or 1920)
    if is_commercial:
        cap_y = float(style.get("caption_y", 0.735))
        if height / max(1, width) >= 1.6 and cap_y > 0.78:
            add_finding(
                findings,
                "warn",
                "CAPTION_UI_COLLISION",
                f"9:16 商业口播字幕位置 caption_y={cap_y:.3f} 超过安全底线 0.78，易撞击抖音/视频号底部文案区。",
                fix_hint="将商业口播默认 captionY 调整至 0.71–0.76（双屏分镜自动切至 0.505）。",
            )

    prev_end = 0.0
    prev_fullscreen = False
    prev_zoom = False
    dead_zone_start: float | None = None
    max_dead_zone = float(style.get("max_dead_zone_sec", 8.0))
    presenter_visible_sec = 0.0
    early_visual_beats = 0
    first_visual_beat_sec: float | None = None
    seen_media_uses: dict[str, list[str]] = {}

    for idx, shot in enumerate(shots):
        sid = str(shot.get("id", f"shot_{idx+1:02d}"))
        start = float(shot.get("start", 0.0))
        end = float(shot.get("end", 0.0))
        kind = str(shot.get("kind", "")).strip()
        dur = end - start
        hit_frame = int(shot.get("hit_frame", round(start * fps)))
        lead_frames = int(shot.get("lead_frames", 0))
        suspense = bool(shot.get("suspense", False))
        zoom = bool(shot.get("zoom", False))
        fullscreen_text = bool(shot.get("fullscreen_text", False))
        whitespace = bool(shot.get("intentional_whitespace", False))
        sfx = str(shot.get("sfx", "")).strip()
        caption = str(shot.get("caption", "")).strip()

        if dur <= 0:
            add_finding(
                findings,
                "error",
                "INVALID_SHOT_DURATION",
                f"镜头 {sid} 时长无效（start={start}, end={end}）。",
                shot_id=sid,
                time_sec=start,
                frame=round(start * fps),
                fix_hint="确保 end > start。",
            )

        if idx == 0 and start > 0.05:
            add_finding(
                findings,
                "error",
                "TIMELINE_GAP",
                f"首个镜头 {sid} 从 {start:.2f}s 开始，开头存在空洞。",
                shot_id=sid,
                time_sec=0.0,
                frame=0,
                fix_hint="让第一个镜头从 0.0 秒起连续覆盖。",
            )
        elif idx > 0 and abs(start - prev_end) > 0.05:
            kind_err = "重叠" if start < prev_end else "空洞"
            add_finding(
                findings,
                "error",
                "TIMELINE_GAP",
                f"镜头 {sid}（{start:.2f}s）与上一镜头结束（{prev_end:.2f}s）之间存在时间{kind_err}。",
                shot_id=sid,
                time_sec=start,
                frame=round(start * fps),
                fix_hint="对齐相邻镜头的 end 与 start，保证连续覆盖。",
            )

        # Hit-point & lead-frame rules (Nine-Hat & open-edits)
        lead_sec = lead_frames / fps if fps > 0 else 0.0
        if suspense and lead_frames > 0:
            add_finding(
                findings,
                "error",
                "SUSPENSE_SPOILER",
                f"悬念镜头 {sid}（落点词「{shot.get('hit_word', '')}」）提前了 {lead_frames} 帧，存在剧透风险。",
                shot_id=sid,
                time_sec=hit_frame / fps,
                frame=hit_frame,
                fix_hint="悬念揭晓词强制设 lead_frames=0，或只提前移动不含答案的引导光标。",
            )
        elif lead_sec > 0.105:
            add_finding(
                findings,
                "error",
                "LEAD_TOO_EARLY",
                f"镜头 {sid} 动效提前 {lead_frames} 帧（{lead_sec:.3f}s），超出 0.10s 上限。",
                shot_id=sid,
                time_sec=hit_frame / fps,
                frame=hit_frame,
                fix_hint="按九帽规范收紧到提前 2 帧（30fps 下约 0.067s），在缓动 90% 处落字。",
            )

        if hit_frame < round(start * fps) - 3 or hit_frame > round(end * fps) + 3:
            add_finding(
                findings,
                "warn",
                "HIT_FRAME_OUT_OF_SHOT",
                f"镜头 {sid} 的 hit_frame={hit_frame} 落在镜头帧范围 [{round(start*fps)}, {round(end*fps)}] 之外。",
                shot_id=sid,
                time_sec=hit_frame / fps,
                frame=hit_frame,
                fix_hint="核对剪后时间线词表并更新 hit_frame。",
            )

        # Empty graphic card check
        has_content = any(
            [
                bool(str(shot.get("text", "")).strip()),
                bool(shot.get("media")),
                bool(shot.get("items")),
                shot.get("value") is not None,
            ]
        )
        if kind not in NON_CARD_KINDS and not whitespace and not has_content:
            add_finding(
                findings,
                "error",
                "EMPTY_CARD",
                f"图形镜头 {sid}（kind={kind}）缺少 text/media/items/value 实质内容。",
                shot_id=sid,
                time_sec=start,
                frame=round(start * fps),
                fix_hint="图形入场 1 秒内必须承载真实信息，补齐内容或改为留白 host 镜头。",
            )

        # Consecutive fullscreen text check (Nine-Hat anti-fatigue)
        if fullscreen_text and prev_fullscreen:
            add_finding(
                findings,
                "error",
                "CONSECUTIVE_FULLSCREEN_TEXT",
                f"镜头 {sid} 与上一镜头连续使用全屏大字，容易造成视觉疲劳与廉价感。",
                shot_id=sid,
                time_sec=start,
                frame=round(start * fps),
                fix_hint="将其中一处改为侧边信息卡、录屏或主持人留白镜头。",
            )

        # Consecutive zoom & cross-cut zoom check
        if zoom and prev_zoom:
            add_finding(
                findings,
                "warn",
                "CONSECUTIVE_ZOOM",
                f"镜头 {sid} 与上一镜头连续推近，可能引起眩晕和廉价感。",
                shot_id=sid,
                time_sec=start,
                frame=round(start * fps),
                fix_hint="保留情绪转折或跳剪处的一次推近，另一处关闭 zoom。",
            )

        if zoom:
            for cut_t in cut_boundaries:
                if start + 0.05 < cut_t < end - 0.05:
                    add_finding(
                        findings,
                        "error",
                        "ZOOM_CROSSES_CUT",
                        f"镜头 {sid}（{start:.2f}-{end:.2f}s）的推近跨过了主轨剪辑点 {cut_t:.2f}s。",
                        shot_id=sid,
                        time_sec=cut_t,
                        frame=round(cut_t * fps),
                        fix_hint="在切点处拆分镜头并重置缩放，避免跨切点推近。",
                    )

        # Unverified numbers check (agent-video-editor hard rule)
        if kind in METRIC_KINDS and not str(shot.get("sourceNote", "")).strip():
            add_finding(
                findings,
                "warn",
                "UNVERIFIED_METRIC",
                f"数字镜头 {sid}（value={shot.get('value')}）缺少 sourceNote 数据来源标注。",
                shot_id=sid,
                time_sec=start,
                frame=round(start * fps),
                fix_hint="补充真实出处到 sourceNote，或在画面标注「待核实」后替换为可核数据。",
            )

        # Orphan SFX check
        has_visual_action = has_content or zoom or (shot.get("gesture", "none") not in ("", "none", "rest"))
        if sfx and (whitespace or not has_visual_action):
            add_finding(
                findings,
                "warn",
                "ORPHAN_SFX",
                f"镜头 {sid} 配置了音效「{sfx}」，但该段为留白或无对应画面动作。",
                shot_id=sid,
                time_sec=start,
                frame=round(start * fps),
                fix_hint="无画面动作绝不加音效，请清空 sfx 或绑定明确入场动作。",
            )

        # Every caption whose first frame belongs here, even if it crosses the shot end.
        # Older storyboards carry just one label and cannot express intra-shot cue lengths.
        cues=shot.get('caption_cues')
        if cues is None:
            cues=[dict(start=round(start*fps),end=round(end*fps),text=caption)] if caption else []
        for cue in cues:
            first,last=cue['start'],cue['end']
            lines=cue['text'].splitlines()
            max_line_w=max((display_width(line) for line in lines),default=0)
            if len(lines)>2 or max_line_w>48:
                add_finding(findings,'warn','CAPTION_TOO_LONG',
                    f"镜头 {sid} 第 {first} 帧字幕偏长（{len(lines)} 行，最大宽度 {max_line_w} 字符单位）。",
                    shot_id=sid,time_sec=first/fps,frame=first,fix_hint='按语义断行，确保数字和单位不被拆开。')
            if last-first<20:
                add_finding(findings,'warn','CAPTION_TOO_SHORT',f"镜头 {sid} 字幕仅显示 {last-first} 帧，建议回看阅读时间。",
                    shot_id=sid,time_sec=first/fps,frame=first,fix_hint='合并短字幕或适当延长，保护揭晓的起音帧。')

        # Visual dead zone check (non-intentional static stretch > max_dead_zone)
        is_static = kind in {"host", "source", "cam"} and not has_content and not zoom and float(shot.get("scale", 1.0) or 1.0) <= 1.01
        if is_static and not whitespace:
            if dead_zone_start is None:
                dead_zone_start = start
            # Elastic pacing threshold for commercial-head: tighter early, relaxed after 60s
            if is_commercial:
                local_limit = 4.5 if end <= 20.0 else (7.5 if end <= 60.0 else 18.0)
            else:
                local_limit = max_dead_zone
            if end - dead_zone_start > local_limit:
                add_finding(
                    findings,
                    "warn",
                    "PACING_ELASTIC_DRIFT" if is_commercial else "VISUAL_DEAD_ZONE",
                    f"从 {dead_zone_start:.2f}s 到 {end:.2f}s 持续 {end-dead_zone_start:.1f}s 无景别/画面变化，超过该时段阈值 {local_limit:.1f}s。",
                    shot_id=sid,
                    time_sec=start,
                    frame=round(start * fps),
                    fix_hint="加入景别跳切（scale 1.12–1.18）、behind_hero/cutout_stage/split，或标 intentional_whitespace=true 留作呼吸。",
                )
        else:
            dead_zone_start = None

        # On-screen copyright watermark / photographer credit check (commercial polish)
        text_blob = " ".join(
            str(shot.get(k, "") or "")
            for k in ("text", "title", "subtitle", "label", "caption")
        )
        if WATERMARK_RE.search(text_blob):
            add_finding(
                findings,
                "error",
                "WATERMARK_TEXT_DETECTED",
                f"镜头 {sid} 画面文字包含开源/图库版权署名（CC BY / Unsplash 等），会直接破坏商业成片观感。",
                shot_id=sid,
                time_sec=start,
                frame=round(start * fps),
                fix_hint="将摄影师与许可署名移入随片 credits.txt 或发布简介，切勿烧录在视频画面中。",
            )

        # Commercial live-action talking-head QA gates
        if is_commercial:
            if kind in PRESENTER_VISIBLE_KINDS:
                presenter_visible_sec += max(0.0, dur)

            is_visual_event = (
                kind not in {"cam", "host", "source", "whitespace"}
                or float(shot.get("scale", 1.0) or 1.0) >= 1.08
                or zoom
                or bool(shot.get("badge"))
                or bool(shot.get("tag"))
            )
            if start < 5.0 and is_visual_event:
                early_visual_beats += 1
                if first_visual_beat_sec is None:
                    first_visual_beat_sec = start

            # Opening 0-12s: ban static speakerless PPT plates
            if start < 12.0 and kind not in PRESENTER_VISIBLE_KINDS and not shot.get("kenBurns") and kind in {"collage", "screen", "quote", "list", "chapter"}:
                add_finding(
                    findings,
                    "error",
                    "OPENING_STATIC_PPT",
                    f"开场前 12s 内的镜头 {sid}（kind={kind}）切出了无真人的静态展板，极易造成黄金开头流失。",
                    shot_id=sid,
                    time_sec=start,
                    frame=round(start * fps),
                    fix_hint="前 12s 改用 behind_hero / person_front / cutout_stage / split，或为多图拼贴开启 kenBurns 动态推进。",
                )

            # Single speakerless B-roll > 4.5s -> upgrade to cutout_stage
            if kind in SPEAKERLESS_BROLL_KINDS and dur > 4.5:
                add_finding(
                    findings,
                    "warn",
                    "BROLL_TOO_LONG_NO_PRESENTER",
                    f"镜头 {sid}（kind={kind}）无真人画外演示持续 {dur:.1f}s，超过商业口播 4.5s 上限。",
                    shot_id=sid,
                    time_sec=start,
                    frame=round(start * fps),
                    fix_hint="超过 4.5s 的外部演示请升级为 cutout_stage（左下白描边抠像小人 + 上半屏展板）或 split 双屏保持在场感。",
                )

            # Final 8s clean outro gate (for videos >= 25s)
            if duration_sec >= 25.0 and end > duration_sec - 8.0 and kind in {"pip_stack", "broll_blur", "dual_stat", "gallery", "select"}:
                add_finding(
                    findings,
                    "warn",
                    "OUTRO_CLUTTER",
                    f"收尾最后 8s 内的镜头 {sid}（kind={kind}）视觉包装过重，干扰走心收口与互动转化。",
                    shot_id=sid,
                    time_sec=start,
                    frame=round(start * fps),
                    fix_hint="最后 8s 撤除多窗/杂乱卡片，切回干净 cam 微推近景（scale 1.12）+ 提问大字或首尾 callback 定格。",
                )

            # Commercial caption hygiene: punctuation noise & hero duplication
            replaces_cap = bool(shot.get("replacesCaption", kind in {"staircase"}))
            hero_txt = str(shot.get("title") or shot.get("text") or "").strip()
            if not replaces_cap and hero_txt and caption and len(hero_txt) >= 3:
                norm_h = re.sub(r"[\s，。！？、；：,.!?…·]", "", hero_txt)
                norm_c = re.sub(r"[\s，。！？、；：,.!?…·]", "", caption)
                if norm_h and norm_c and (norm_h in norm_c or norm_c in norm_h) and kind in {"collage", "quote", "behind_hero", "pip_focus"}:
                    if len(norm_h) >= 4:
                        add_finding(
                            findings,
                            "warn",
                            "CAPTION_HERO_DUPLICATION",
                            f"镜头 {sid} 大字「{hero_txt}」与底部字幕「{caption}」内容复读。",
                            shot_id=sid,
                            time_sec=start,
                            frame=round(start * fps),
                            fix_hint="设置 replacesCaption=true（或 captions=false）由大字直接承载该句，避免双层复读。",
                        )
            for cue in cues:
                ct = cue.get("text", "").strip()
                if ct and PUNCT_NOISE_RE.search(ct):
                    add_finding(
                        findings,
                        "warn",
                        "CAPTION_PUNCTUATION_NOISE",
                        f"镜头 {sid} 第 {cue['start']} 帧字幕残留常规逗号/句号（「{ct}」），商业口播建议去标点按气口断行。",
                        shot_id=sid,
                        time_sec=cue["start"] / fps,
                        frame=cue["start"],
                        fix_hint="开启 studio.stripPunctuation=true 或手工剔除句末/行内逗号句号（保留？！《》“”）。",
                    )

            # Asset deduplication check (allow explicit callback=true)
            if not shot.get("callback"):
                for mkey in shot.get("media") or []:
                    if mkey and mkey != "source":
                        seen_media_uses.setdefault(mkey, []).append(sid)

        prev_end = end
        prev_fullscreen = fullscreen_text
        prev_zoom = zoom

    if is_commercial and prev_end > 0:
        presence_ratio = presenter_visible_sec / prev_end
        if presence_ratio < 0.82:
            add_finding(
                findings,
                "warn",
                "PRESENTER_PRESENCE_LOW",
                f"全片主播在场可见率仅 {presence_ratio*100:.1f}%，低于商业口播信任底线 82%。",
                fix_hint="将长段无人物图文/B-roll 升级为 cutout_stage、person_front、split 或 pip_focus。",
            )
        if prev_end >= 10.0 and (early_visual_beats < 2 or (first_visual_beat_sec is not None and first_visual_beat_sec > 1.8)):
            add_finding(
                findings,
                "warn",
                "HOOK_OPENING_WEAK",
                f"黄金前 5 秒仅检测到 {early_visual_beats} 次视觉层级变化（首次于 {first_visual_beat_sec}s），建议 ≥2 次且首事件 ≤1.8s。",
                time_sec=0.0,
                frame=0,
                fix_hint="在 0–5s 内叠加 behind_hero / person_front / staircase 或干脆景别跳切（scale 1.15）。",
            )
        for mkey, sids in seen_media_uses.items():
            if len(sids) > 1:
                add_finding(
                    findings,
                    "warn",
                    "ASSET_DUPLICATE_USE",
                    f"素材「{mkey}」在非呼应镜头中重复使用了 {len(sids)} 次（{', '.join(sids)}），容易显露素材匮乏。",
                    fix_hint="替换为新的高相关素材，或若系首尾情绪呼应，请在复现镜头标注 callback=true。",
                )

    if duration_sec > 0 and abs(prev_end - duration_sec) > 0.15:
        add_finding(
            findings,
            "warn",
            "DURATION_MISMATCH",
            f"分镜末帧结束于 {prev_end:.2f}s，与声明总时长 {duration_sec:.2f}s 不一致。",
            time_sec=prev_end,
            frame=round(prev_end * fps),
            fix_hint="核对 duration_sec 或最后一个镜头的 end。",
        )

    stats = {
        "fps": fps,
        "declared_duration_sec": duration_sec,
        "covered_duration_sec": round(prev_end, 3),
        "shot_count": len(shots),
        "cut_count": len(cuts),
        "fonts": fonts,
        "accent_colors": accents,
    }
    return findings, stats


def inspect_video_file(
    video_path: Path,
    sb: dict[str, Any],
    findings: list[dict[str, Any]],
    stills_dir: Path | None = None,
) -> dict[str, Any]:
    ffprobe = shutil.which("ffprobe")
    ffmpeg = shutil.which("ffmpeg")
    media_info: dict[str, Any] = {"path": str(video_path)}

    if not ffprobe or not ffmpeg:
        add_finding(
            findings,
            "warn",
            "FFMPEG_MISSING",
            "未检测到 ffprobe/ffmpeg，跳过物理音画与响度检查。",
            fix_hint="安装 ffmpeg 后重新运行 local_qc.py。",
        )
        return media_info

    # 1. ffprobe stream & format info
    probe_cmd = [
        ffprobe,
        "-v",
        "error",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        str(video_path),
    ]
    proc = subprocess.run(probe_cmd, capture_output=True, text=True, check=False)
    if proc.returncode != 0:
        add_finding(
            findings,
            "error",
            "VIDEO_PROBE_FAILED",
            f"ffprobe 无法解析视频文件：{proc.stderr.strip()[:200]}",
            fix_hint="确认视频导出完整且未损坏。",
        )
        return media_info

    pdata = json.loads(proc.stdout)
    vstream = next((s for s in pdata.get("streams", []) if s.get("codec_type") == "video"), None)
    astream = next((s for s in pdata.get("streams", []) if s.get("codec_type") == "audio"), None)
    dur = float(pdata.get("format", {}).get("duration", 0.0))
    media_info["duration_sec"] = round(dur, 3)

    if vstream:
        w = int(vstream.get("width", 0))
        h = int(vstream.get("height", 0))
        r_fr = vstream.get("r_frame_rate", "0/1")
        num, den = (int(x) for x in r_fr.split("/")) if "/" in r_fr else (int(r_fr), 1)
        actual_fps = round(num / den, 3) if den else 0.0
        media_info.update(
            {
                "width": w,
                "height": h,
                "fps": actual_fps,
                "video_codec": vstream.get("codec_name"),
            }
        )
        exp_w = sb.get("width")
        exp_h = sb.get("height")
        if exp_w and exp_h and (w != exp_w or h != exp_h):
            add_finding(
                findings,
                "warn",
                "RESOLUTION_MISMATCH",
                f"成片分辨率 {w}×{h} 与分镜声明 {exp_w}×{exp_h} 不一致。",
                fix_hint="检查 Cutting Room 导出规格或本地渲染分辨率。",
            )

    # 2. EBU R128 loudness & true peak check
    if astream:
        media_info["audio_codec"] = astream.get("codec_name")
        ebur_cmd = [
            ffmpeg,
            "-hide_banner",
            "-nostats",
            "-i",
            str(video_path),
            "-af",
            "ebur128=peak=true",
            "-f",
            "null",
            "-",
        ]
        eproc = subprocess.run(ebur_cmd, capture_output=True, text=True, check=False)
        stderr = eproc.stderr
        i_match = re.search(r"Summary:.*?I:\s*(-?\d+(?:\.\d+)?)\s*LUFS", stderr, re.S)
        tp_match = re.search(r"True peak:.*?Peak:\s*(-?\d+(?:\.\d+)?)\s*dBFS", stderr, re.S)
        target_lufs = float(sb.get("audio", {}).get("target_lufs", -14.0))
        max_tp = float(sb.get("audio", {}).get("max_true_peak_dbtp", -1.0))

        if i_match:
            lufs = float(i_match.group(1))
            media_info["integrated_lufs"] = lufs
            if abs(lufs - target_lufs) > 2.5:
                add_finding(
                    findings,
                    "warn",
                    "AUDIO_LOUDNESS_OUT_OF_RANGE",
                    f"综合响度为 {lufs:.1f} LUFS，偏离目标 {target_lufs:.1f} LUFS 超过 2.5 dB。",
                    fix_hint="使用 loudnorm 将综合响度规范至 -14 ~ -16 LUFS。",
                )
        if tp_match:
            tp = float(tp_match.group(1))
            media_info["true_peak_dbtp"] = tp
            if tp > max_tp:
                add_finding(
                    findings,
                    "error",
                    "AUDIO_TRUE_PEAK_CLIP",
                    f"真峰值达到 {tp:.2f} dBTP，超过安全上限 {max_tp:.1f} dBTP，存在手机扬声器削波爆音风险。",
                    fix_hint="加砖墙限制器或 loudnorm TP=-1.0 重新混音。",
                )
    else:
        add_finding(
            findings,
            "error",
            "AUDIO_MISSING",
            "视频文件没有音频轨。",
            fix_hint="核对导出设置是否误关音轨。",
        )

    # 3. Extract key stills around hit_frames for Gemini visual audit
    if stills_dir is not None and vstream:
        stills_dir.mkdir(parents=True, exist_ok=True)
        fps = float(sb.get("fps", media_info.get("fps", 30) or 30))
        extracted: list[str] = []
        for shot in sb.get("shots", [])[:12]:
            sid = str(shot.get("id", "shot"))
            hf = int(shot.get("hit_frame", round(float(shot.get("start", 0)) * fps)))
            ts = max(0.0, min(dur - 0.05 if dur > 0.1 else 0.0, hf / fps))
            out_png = stills_dir / f"{sid}_f{hf:05d}.png"
            sproc = subprocess.run(
                [
                    ffmpeg,
                    "-hide_banner",
                    "-loglevel",
                    "error",
                    "-y",
                    "-ss",
                    f"{ts:.3f}",
                    "-i",
                    str(video_path),
                    "-frames:v",
                    "1",
                    str(out_png),
                ],
                capture_output=True,
                text=True,
                check=False,
            )
            if sproc.returncode == 0 and out_png.exists():
                extracted.append(str(out_png))
        media_info["extracted_stills"] = extracted

    return media_info


def main() -> int:
    parser = argparse.ArgumentParser(description="知识猫双工剪辑 · 本地初检脚本")
    parser.add_argument("--storyboard", type=Path, required=True, help="分镜 JSON 路径")
    parser.add_argument("--video", type=Path, default=None, help="可选：待核验的成片 MP4 路径")
    parser.add_argument("--stills-dir", type=Path, default=None, help="可选：落点关键帧抽帧输出目录")
    parser.add_argument("--out", type=Path, default=Path("qc_report.json"), help="初检报告输出 JSON 路径")
    parser.add_argument("--no-fail", action="store_true", help="即使存在 error 也返回 0 退出码")
    args = parser.parse_args()

    if not args.storyboard.exists():
        print(f"[ERROR] 找不到分镜文件：{args.storyboard}", file=sys.stderr)
        return 1

    sb = json.loads(args.storyboard.read_text(encoding="utf-8"))
    findings, stats = check_storyboard(sb)

    media_info = None
    if args.video is not None:
        if not args.video.exists():
            add_finding(
                findings,
                "error",
                "VIDEO_NOT_FOUND",
                f"指定的成片文件不存在：{args.video}",
                fix_hint="先从 Cutting Room 导出或本地渲染成片后再做媒体核验。",
            )
        else:
            media_info = inspect_video_file(args.video, sb, findings, args.stills_dir)

    errors = sum(1 for f in findings if f["severity"] == "error")
    warns = sum(1 for f in findings if f["severity"] == "warn")

    report = {
        "tool": "zhishimao-dual-cut/local_qc.py",
        "storyboard": str(args.storyboard.resolve()),
        "summary": {
            "errors": errors,
            "warnings": warns,
            "status": "pass" if errors == 0 else "fail",
        },
        "stats": stats,
        "media": media_info,
        "findings": findings,
    }

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(f"[local_qc] 完成：{errors} error(s), {warns} warning(s) -> {args.out}")
    for item in findings:
        loc = f"@{item['time_sec']}s(f{item['frame']})" if item["frame"] is not None else ""
        print(f"  - [{item['severity'].upper()}] {item['rule_id']} {loc}: {item['message']}")

    if errors > 0 and not args.no_fail:
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
