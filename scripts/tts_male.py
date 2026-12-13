#!/usr/bin/env python3
"""Voice synthesizer for zhishimao-dual-cut.

Supports:
1. Fish Audio S3 Pro Free (`--engine fish`, model `s3-pro-free`, needs FISH_AUDIO_API_KEY)
2. Edge-TTS (`--engine edge`, zero API key, neural Chinese male voices + auto SRT timestamps)
3. macOS native `say` (`--engine say`, offline timing-only fallback)
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import wave
from pathlib import Path

RECOMMENDED_MALE_VOICES = {
    "edge": [
        ("zh-CN-YunxiNeural", "云希：年轻干练、科技科普口播首选（推荐 rate=+8%）"),
        ("zh-CN-YunjianNeural", "云健：沉稳厚重、硬核拆解与观点压场"),
        ("zh-CN-YunyangNeural", "云扬：新闻播音质感、咬字极清晰"),
    ],
    "fish": [
        ("s3-pro-free (默认或指定 reference_id)", "Fish Audio S3 Pro Free，额度以服务端为准"),
    ],
    "say": [
        ("Eddy (中文（中国大陆）)", "macOS 离线男声占位，仅用于断网测节奏"),
        ("Reed (中文（中国大陆）)", "macOS 离线男声占位，仅用于断网测节奏"),
    ],
}


def finalize_streaming_wav(path: Path) -> None:
    with path.open("r+b") as audio:
        header = audio.read(44)
        if len(header) != 44 or header[:4] != b"RIFF" or header[36:40] != b"data":
            return
        riff_size = struct.unpack_from("<I", header, 4)[0]
        data_size = struct.unpack_from("<I", header, 40)[0]
        if (riff_size, data_size) not in {(0xFFFFFF24, 0xFFFFFF00), (0xFFFFFFFF, 0xFFFFFFFF), (36, 0)}:
            return
        file_size = audio.seek(0, os.SEEK_END)
        if file_size <= 44:
            raise RuntimeError("Fish Audio 返回空 WAV。")
        audio.seek(4)
        audio.write(struct.pack("<I", file_size - 8))
        audio.seek(40)
        audio.write(struct.pack("<I", file_size - 44))


def verify_wav(path: Path) -> tuple[float, int]:
    with wave.open(str(path), "rb") as w:
        frames = w.getnframes()
        rate = w.getframerate()
        if frames <= 0 or rate <= 0:
            raise RuntimeError("生成的 WAV 没有有效音频帧。")
        return frames / rate, rate


def synth_fish(text: str, out_wav: Path, voice_id: str | None, timeout: int) -> dict:
    api_key = os.environ.get("FISH_AUDIO_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("未设置环境变量 FISH_AUDIO_API_KEY。")

    payload: dict = {"text": text, "format": "wav", "language": "zh-CN"}
    if voice_id:
        payload["reference_id"] = voice_id.strip()

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "Accept": "audio/wav",
        "User-Agent": "zhishimao-dual-cut/2.0",
        "model": "s3-pro-free",
    }
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")

    out_wav.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=out_wav.parent, suffix=".tmp.wav", delete=False) as tmp:
        tmp_path = Path(tmp.name)
    try:
        for attempt in range(3):
            req = urllib.request.Request(
                "https://api.fish.audio/v1/tts",
                data=body,
                headers=headers,
                method="POST",
            )
            try:
                with urllib.request.urlopen(req, timeout=timeout) as resp:
                    if resp.status == 200:
                        with tmp_path.open("wb") as f:
                            shutil.copyfileobj(resp, f, 256 * 1024)
                        break
                    raise RuntimeError(f"Fish Audio S3 Pro Free 请求失败（HTTP {resp.status}）。")
            except urllib.error.HTTPError as he:
                if he.code == 429 and attempt < 2:
                    time.sleep(2 ** (attempt + 1))
                    continue
                raise RuntimeError(f"Fish Audio S3 Pro Free 请求失败（HTTP {he.code}）。") from None
        finalize_streaming_wav(tmp_path)
        dur, rate = verify_wav(tmp_path)
        tmp_path.replace(out_wav)
        return {"engine": "fish:s3-pro-free", "voice": voice_id or "default", "duration_sec": round(dur, 3), "sample_rate": rate}
    finally:
        tmp_path.unlink(missing_ok=True)


def parse_srt_to_timestamps(srt_path: Path) -> list[dict]:
    if not srt_path.exists():
        return []
    blocks = re.split(r"\n\s*\n", srt_path.read_text(encoding="utf-8-sig").strip())
    items: list[dict] = []

    def to_sec(ts: str) -> float:
        h, m, rest = ts.replace(",", ".").split(":")
        return int(h) * 3600 + int(m) * 60 + float(rest)

    for b in blocks:
        lines = [ln.strip() for ln in b.splitlines() if ln.strip()]
        if len(lines) < 3 or "-->" not in lines[1]:
            continue
        st, ed = [x.strip() for x in lines[1].split("-->", 1)]
        items.append({"start": round(to_sec(st), 3), "end": round(to_sec(ed), 3), "text": " ".join(lines[2:])})
    return items


def synth_edge(text: str, out_wav: Path, out_srt: Path | None, voice: str, rate: str) -> dict:
    edge_bin = shutil.which("edge-tts")
    ffmpeg = shutil.which("ffmpeg")
    if not edge_bin:
        raise RuntimeError("未找到 edge-tts，可通过 `uv tool install edge-tts` 或 `pip install edge-tts` 安装。")
    if not ffmpeg:
        raise RuntimeError("需要 ffmpeg 将 edge-tts 输出转码为 48kHz PCM WAV。")

    out_wav.parent.mkdir(parents=True, exist_ok=True)
    mp3_tmp = out_wav.with_suffix(".edge.mp3")
    srt_target = out_srt or out_wav.with_suffix(".srt")

    cmd = [
        edge_bin,
        "--voice",
        voice,
        "--rate",
        rate,
        "--text",
        text,
        "--write-media",
        str(mp3_tmp),
        "--write-subtitles",
        str(srt_target),
    ]
    env = os.environ.copy()
    # Try once with clean proxy/cert fallback if local MITM proxy rejects bing websocket cert
    proc = subprocess.run(cmd, capture_output=True, text=True, env=env, check=False)
    if proc.returncode != 0 and "CERTIFICATE_VERIFY_FAILED" in (proc.stderr or ""):
        clean_env = {k: v for k, v in env.items() if k.lower() not in {"http_proxy", "https_proxy", "all_proxy", "ssl_cert_file"}}
        proc = subprocess.run(cmd, capture_output=True, text=True, env=clean_env, check=False)
    if proc.returncode != 0:
        raise RuntimeError(f"edge-tts 合成失败：{proc.stderr.strip()[-400:]}")

    fproc = subprocess.run(
        [ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-i", str(mp3_tmp), "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le", str(out_wav)],
        capture_output=True,
        text=True,
        check=False,
    )
    mp3_tmp.unlink(missing_ok=True)
    if fproc.returncode != 0:
        raise RuntimeError(f"ffmpeg 转码 WAV 失败：{fproc.stderr.strip()[:200]}")

    dur, sr = verify_wav(out_wav)
    return {
        "engine": "edge-tts",
        "voice": voice,
        "rate": rate,
        "duration_sec": round(dur, 3),
        "sample_rate": sr,
        "srt": str(srt_target) if srt_target.exists() else None,
    }


def synth_say(text: str, out_wav: Path, voice: str) -> dict:
    say_bin = shutil.which("say")
    ffmpeg = shutil.which("ffmpeg")
    if not say_bin or not ffmpeg:
        raise RuntimeError("当前环境缺少 macOS `say` 或 `ffmpeg`。")
    out_wav.parent.mkdir(parents=True, exist_ok=True)
    aiff_tmp = out_wav.with_suffix(".say.aiff")
    try:
        p1 = subprocess.run([say_bin, "-v", voice, "-o", str(aiff_tmp), text], capture_output=True, text=True, check=False)
        if p1.returncode != 0:
            raise RuntimeError(f"macOS say 失败：{p1.stderr.strip()}")
        p2 = subprocess.run(
            [ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-i", str(aiff_tmp), "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le", str(out_wav)],
            capture_output=True,
            text=True,
            check=False,
        )
        if p2.returncode != 0:
            raise RuntimeError(f"ffmpeg 转换失败：{p2.stderr.strip()}")
        dur, sr = verify_wav(out_wav)
        return {"engine": "macos-say (offline-placeholder)", "voice": voice, "duration_sec": round(dur, 3), "sample_rate": sr}
    finally:
        aiff_tmp.unlink(missing_ok=True)


def main() -> int:
    parser = argparse.ArgumentParser(description="知识猫男声配音脚本（Fish S3 Free / Edge-TTS / macOS say）")
    parser.add_argument("--list-voices", action="store_true", help="列出推荐中文男声")
    parser.add_argument("--text", type=str, default=None, help="直接传入合成文本")
    parser.add_argument("--text-file", type=Path, default=None, help="读取 UTF-8 配音文本文件")
    parser.add_argument("--engine", choices=["auto", "fish", "edge", "say"], default="fish", help="合成引擎")
    parser.add_argument("--voice", type=str, default="", help="音色名或 Fish reference_id（edge 默认 zh-CN-YunxiNeural）")
    parser.add_argument("--rate", type=str, default="+8%", help="Edge-TTS 语速（如 +0%%, +8%%, +12%%）")
    parser.add_argument("--out", type=Path, default=Path("voice.wav"), help="输出 48kHz WAV 路径")
    parser.add_argument("--srt", type=Path, default=None, help="可选 SRT 输出路径（仅 edge-tts 自动产出）")
    parser.add_argument("--allow-offline-fallback", action="store_true", help="兼容旧标志。auto 只调用 Fish，不会改换引擎。")
    parser.add_argument("--timeout", type=int, default=180, help="请求超时秒数")
    args = parser.parse_args()

    if args.list_voices:
        print("=== 推荐中文男声列表 ===")
        for eng, rows in RECOMMENDED_MALE_VOICES.items():
            print(f"\n[{eng}]")
            for vid, desc in rows:
                print(f"  - {vid}: {desc}")
        return 0

    if args.text:
        text = args.text.strip()
    elif args.text_file and args.text_file.exists():
        text = args.text_file.read_text(encoding="utf-8-sig").strip()
    else:
        print("[ERROR] 请传入 --text 或 --text-file（或用 --list-voices 查看音色）。", file=sys.stderr)
        return 1

    if not text or args.out.suffix.lower()!='.wav':
        parser.error("请提供非空文本与 .wav 输出文件。")
    targets=[args.out,args.out.with_suffix('.timestamps.json')]
    if args.engine=='edge':targets.extend([args.srt or args.out.with_suffix('.srt'),args.out.with_suffix('.edge.mp3')])
    if any(f.exists() for f in targets) or len(set(targets))!=len(targets):
        parser.error("请选择未使用的输出文件名。")
    try:
        if args.engine in ("fish","auto"):
            info = synth_fish(text, args.out, args.voice or None, args.timeout)
        elif args.engine == "edge":
            info = synth_edge(text, args.out, args.srt, args.voice or "zh-CN-YunxiNeural", args.rate)
        elif args.engine == "say":
            info = synth_say(text, args.out, args.voice or "Eddy (中文（中国大陆）)")
        ts_path = args.out.with_suffix(".timestamps.json")
        srt_path = Path(info["srt"]) if info.get("srt") else None
        meta = {**info, "wav": str(args.out), "segments": parse_srt_to_timestamps(srt_path) if srt_path else []}
        ts_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"[tts_male] 合成完成：{args.out}（{info['duration_sec']}s, {info['engine']}, voice={info['voice']}）")
        return 0
    except Exception as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
