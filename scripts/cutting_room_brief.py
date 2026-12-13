#!/usr/bin/env python3
"""Compile storyboard.json + style-card.md into a Renoise Cutting Room edit_video brief."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path


def parse_materials(raw: str) -> list[tuple[str, str]]:
    pairs: list[tuple[str, str]] = []
    if not raw.strip():
        return pairs
    for chunk in raw.split(","):
        chunk = chunk.strip()
        if not chunk:
            continue
        if "=" in chunk:
            label, ref = chunk.split("=", 1)
            pairs.append((label.strip(), ref.strip()))
        else:
            pairs.append(("素材", chunk))
    return pairs


def normalize_token(ref: str) -> str:
    if ref.startswith(("@material:", "@task:", "@edit:")):
        return ref
    if ref.startswith(("material:", "task:")):
        return f"@{ref}"
    return ref


def compile_brief(sb: dict, style_text: str, materials: list[tuple[str, str]]) -> tuple[str, str, str]:
    title = sb.get("title", sb.get("project", "口播剪辑项目"))
    aspect = sb.get("aspect", "3:4")
    fps = sb.get("fps", 30)
    duration = sb.get("duration_sec", 0)
    style = sb.get("style", {})
    audio = sb.get("audio", {})
    cuts = sb.get("cuts", [])
    shots = sb.get("shots", [])

    lines: list[str] = []
    lines.append(f"【剪辑目标】制作《{title}》，画幅 {aspect}，帧率 {fps} fps，目标时长约 {duration:.3f} 秒。")
    lines.append("风格定位：高级克制网感（九帽节拍 + 大师清晰视觉 + 知识猫黑白瑞士极简风），严禁花哨廉价特效堆砌。")
    lines.append("")

    # Materials section
    lines.append("【素材清单与角色分工（严禁凭空生成额外素材，未点名音轨请静音）】")
    if materials:
        for label, ref in materials:
            lines.append(f"- {label}：{normalize_token(ref)}")
    else:
        seen = []
        for c in cuts:
            src = c.get("source_id")
            if src and src not in seen:
                seen.append(src)
                lines.append(f"- 主轨素材：{normalize_token(src)}")
        if not seen:
            lines.append("- 请使用当前项目已挂载的主口播与录屏素材，B-roll 补镜全部静音。")
    lines.append("")

    # Rough cut list
    if cuts:
        lines.append("【主轨删留与剪辑点（人声为基准时钟，保留悬念停顿）】")
        for c in cuts:
            lines.append(
                f"- {c.get('id', 'cut')}：取 {normalize_token(str(c.get('source_id', '主素材')))} "
                f"{c.get('source_start', 0)}s–{c.get('source_end', 0)}s -> 成片 "
                f"{c.get('edit_start', 0)}s–{c.get('edit_end', 0)}s（{c.get('note', '按原速保留')}）"
            )
        lines.append("")

    # Shot-by-shot cues
    lines.append("【逐段网感分镜与落点规则】")
    for s in shots:
        sid = s.get("id", "shot")
        st, ed = s.get("start", 0), s.get("end", 0)
        kind = s.get("kind", "host")
        hit_word = s.get("hit_word", "")
        lead = s.get("lead_frames", 0)
        suspense = "悬念词零抢跑" if s.get("suspense") else f"提前{lead}帧并在缓动90%处落字"
        zoom_note = "有动机轻微推近(不跨切点)" if s.get("zoom") else "不推近"
        sfx = s.get("sfx") or "无音效"
        if s.get("intentional_whitespace"):
            lines.append(f"- {st:.2f}s–{ed:.2f}s [{sid}/{kind}] 刻意留白，不加图形，不加音效。字幕：{s.get('caption', '')}")
        else:
            extra = []
            if s.get("hook_type"):
                extra.append(f"3秒钩子:{s['hook_type']}")
            if s.get("text"):
                extra.append(f"画面字:{s['text']}")
            if s.get("value") is not None:
                extra.append(f"数字滚动:{s['value']}{s.get('unit', '')}(来源:{s.get('sourceNote', '待核')})")
            if s.get("items"):
                extra.append(f"清单项:{'/'.join(map(str, s['items']))}")
            if s.get("note"):
                extra.append(str(s["note"]))
            lines.append(
                f"- {st:.2f}s–{ed:.2f}s [{sid}/{kind}] 落点词「{hit_word}」({suspense})｜{zoom_note}｜音效:{sfx}｜{'；'.join(extra)}"
            )
    lines.append("")

    # Visual & audio guardrails
    fonts = "、".join(style.get("fonts", ["PingFang SC", "JetBrains Mono"]))
    accents = "、".join(style.get("accent_colors", ["#D12B2B"]))
    lines.append("【高级感铁律与声音混音规范】")
    lines.append(f"1. 视觉系统：字体仅限 {fonts}（≤2种）；强调色仅用 {accents}（1个）；底部字幕安全区 y={style.get('caption_y', 0.86)}，右侧留白避开平台按钮，绝不遮挡人脸。")
    lines.append("2. 克制纪律：严禁连续两个全屏大字；严禁连续两句推近；图形出现时必须立刻有内容（禁止空卡片）。")
    lines.append(
        f"3. 声音规范：B-roll 补镜静音；BGM 比人声低 {abs(audio.get('bgm_duck_db', -20)):.0f} dB 并在说话时自动闪避；"
        f"SFX 低约 {abs(audio.get('sfx_db', -15)):.0f} dB 且严格绑定画面动作；停顿垫房间底噪；"
        f"成片目标响度 {audio.get('target_lufs', -14.0)} LUFS，真峰值 ≤ {audio.get('max_true_peak_dbtp', -1.0)} dBTP。"
    )
    lines.append("4. 版本与交付：保留历史版本并创建新版本；同时输出干净可修改时间线，避免在已烧字素材上叠加第二层字幕。")

    if style_text.strip():
        snippet = style_text.strip()
        lines.append("")
        lines.append("【附：账号风格卡摘录】")
        lines.append(snippet)

    brief = "\n".join(lines).strip()
    # Keep every shot. Check the actual tool length limit before submission.

    summary = f"按知识猫高级网感分镜剪辑《{title}》（{aspect}、约 {duration:.0f} 秒），按风格卡与审核后的落点精修。"

    commands_hint = (
        "先核对项目版本和可用工具，查看真实片段、轨道和剪点。"
        "需要微调时写明当前值、目标值和原因。拿到估价与授权后，再按工具实际格式执行。"
    )
    return brief, summary, commands_hint


def main() -> int:
    parser = argparse.ArgumentParser(description="将 storyboard.json 编译为 Renoise Cutting Room 完整精修参考，接回本地请用 dual_cut.py prepare")
    parser.add_argument("--storyboard", type=Path, required=True, help="分镜 JSON 路径")
    parser.add_argument("--style", type=Path, default=None, help="可选：style-card.md 路径")
    parser.add_argument("--materials", type=str, default="", help="可选素材映射，如 '主轨=material:123,补镜=material:456'")
    parser.add_argument("--out", type=Path, default=Path("cutting-room-brief.txt"), help="输出 Brief 文本文件")
    parser.add_argument("--json-out", type=Path, default=None, help="可选：输出含 brief/summary/commands 的 JSON 载荷")
    args = parser.parse_args()

    if not args.storyboard.exists():
        print(f"[ERROR] 找不到分镜文件：{args.storyboard}", file=sys.stderr)
        return 1

    sb = json.loads(args.storyboard.read_text(encoding="utf-8"))
    style_text = args.style.read_text(encoding="utf-8") if args.style and args.style.exists() else ""
    materials = parse_materials(args.materials)
    brief, summary, commands_hint = compile_brief(sb, style_text, materials)

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(brief + "\n", encoding="utf-8")

    if args.json_out:
        payload = {
            "title": sb.get("title", "AI 口播剪辑"),
            "aspect": sb.get("aspect", "3:4"),
            "durationSec": sb.get("duration_sec"),
            "summary": summary,
            "brief": brief,
            "commands_template": commands_hint,
        }
        args.json_out.parent.mkdir(parents=True, exist_ok=True)
        args.json_out.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(f"[cutting_room_brief] 已生成 Brief（{len(brief)} 字符）-> {args.out}")
    print(f"[cutting_room_brief] 卡片 summary：{summary}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
