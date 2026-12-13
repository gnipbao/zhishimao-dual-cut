# 用一份计划剪完全片

下面从项目根目录出发。脚本用相对于本 Skill 的路径，路径里有空格时用引号包住。`--out` 给一个尚不存在的目录。示例中的文件名换为自己的。

## 检查环境

```sh
K=.agents/skills/zhishimao-dual-cut
D="$K/scripts/dual_cut.py"
python3 -B "$D" doctor
```

本地绘制需要 Python 3.10 或更新版本、NumPy、Node.js 20 或更新版本、`@napi-rs/canvas`、带 libx264、drawtext 和 ebur128 的 FFmpeg、FFprobe、Fontconfig 以及可用的中文字体。Three.js 在包里。macOS 默认苹方和 Menlo，其他平台准备 Noto Sans CJK SC 和等宽字体。换字体后检查断行。只有缺依赖时才需要安装，例如在已经有 Node、Python、FFmpeg 和 Fontconfig 的机器上使用以下命令。安装会访问包仓库。

```sh
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install numpy
npm install --prefix "$K" --no-audit --no-fund
python3 -B "$D" doctor
python3 -B "$D" demo --jobs 2 --out 试片
```

`localRender` 表示已发现主要依赖。用试片验证编码器、字体和画面。`agy`、`codex` 和 Fish 密钥只在需要相应功能时使用。`doctor` 只显示密钥是否存在，不请求账户或联网。切勿把密钥放在计划、提示词、命令行参数或安装包。

## 原片有重复、错词和停顿

先用 `python3 -B "$K/scripts/cut.py" inspect 原片.mp4 检查` 看关键帧和音量。缺字幕时可以用 [本地转录](render.md)，再听清专名、数字、否定词和口误。对照原片和原片 SRT，决定哪些区间可以动。下面的两条路径任选一条。

```sh
python3 -B "$D" draft 原片.mp4 原片.srt --original --decisions 删留.json --out 初排
```

```sh
python3 -B "$D" draft 原片.mp4 原片.srt --original --gemini --out 编排候选
```

第二条只在授权使用 Gemini 处理字幕和时码时运行。省略 `--gemini` 和 `--decisions` 时完整保留。示例删留文件只表示格式，须按实际字幕填写，切口不得截断一个字幕区间。

```json
{
  "summary": "保留说完整的第二遍",
  "decisions": [
    {"action":"drop","start":30,"end":60,"reason":"第一遍完整重复"},
    {"action":"protect","start":89,"end":91,"reason":"留住换气"}
  ]
}
```

原片位置用所选输出帧率换算，默认 30 fps。区间从 0 开始，含入不含出，按时间先后排列且不重叠。`review` 只标记待复听，和 `protect` 一样完整保留。核对 `cut-list.md` 的原话、删留理由与两套坐标。想改决定就复制 `decisions.json`，换输出目录再跑一次 `draft --original --decisions`。结果还没动原片。

单机位、正向、原速、画声同步的素材，确认剪口后可直接在本地执行。视频指纹不匹配会拒绝沿用剪口。多机位、变速和复杂 L/J 剪辑先在剪辑室处理，交回同版主轨和字幕。

```sh
python3 -B "$D" run 初排 --raw 原片.mp4 --out 本地版 --compare --jobs 2
```

`rough.mp4` 和 `rough.map.json` 给出执行后的主轨与映射。前后对照使用同一条剪后的主轨，展示包装差异。原片比成片长时，不把两个不同时钟的文件直接拼成对照。

## 剪后素材、文章配音与现成工程

```sh
python3 -B "$D" draft 剪后.mp4 剪后.srt --card 录屏.mp4 --out 主轨计划
python3 -B "$D" run 主轨计划 --compare --out 精修版 --jobs 2
```

`--card` 可重复提供图片或录屏作为素材库。要演示点击操作，在计划指定 `screen` 与 `clip`，预览时核对取景、光标和时长。自动分镜只是建议，关键词可能触发全屏示意镜头，真实界面优先用自己的画面。需要整段保留视频时，将相应镜头设为 `source`。视频已带字幕或音乐时见 [回片处理](renoise-cutting-room.md)。

```sh
python3 -B "$D" voice 配音文本.txt --out 人声.wav
python3 -B "$D" draft 人声.wav 人声.srt --voice-only --presenter cat --out 知识猫初排
python3 -B "$D" run 知识猫初排 --jobs 2 --cache 帧缓存 --out 知识猫第一版
```

已有干声时跳过第一条。`voice` 仅向 Fish Audio 发送已经授权的文本和可选音色。系统环境读取 `FISH_AUDIO_API_KEY` 及可选 `FISH_AUDIO_VOICE_ID`。固定请求 `s3-pro-free`，失败时不切换供应商。额度以账户为准。输出 WAV 和录音元数据，**不会凭空产出逐词时间码**。第二条需要另行提供与 WAV 对齐的 SRT，可用本地转录后复听。长文先分段配音、核准重音，再锁定总长。相关方法见 [角色与配音](pixel-cat-studio.md)。

```sh
python3 -B "$D" prepare storyboard.json --style style-card.md --out 预检
python3 -B "$D" run 预检 --source 剪后.mp4 --out 精修
python3 -B "$D" run 总时间线.json --board 旧版分镜.json --out 旧片新版 --jobs 2
```

以上最后一条独立演示旧工程导入。`--board` 只补同版标签、删留和核对依据。秒表用 `start/end` 表示剪后秒数、`hit_frame` 用全片帧号。旧式 `orbit_3d` 在知识猫场景转为 `ring`，真人项目改为 `orbit`，需同版蒙版或明确仅作前景。可用 `--media 名称=文件` 绑定本地图库。`--source` 是锁定的剪后主轨，`--raw` 是要执行删留的原片，`--voice` 是替代人声。不要把未剪原片填进 `--source`。

## 单一时间线与返回值

`plan.json` 里的 `studio.shots` 是连续的整数帧区间，`captions` 是 `[入帧,出帧,原话]`。每镜 `edit.id` 固定。时码四舍五入到帧，边界只换算一次。路径相对于计划文件。`editMeta.cuts` 关联原片与成片。剪后再修改删口应重新编排，别手改导出的分镜摘要。

- `prepare` 输出 `preflight.json`、`shots.md`、`captions.srt`、派生分镜、两份任务说明和 `renoise-handoff.json`。已完成上下文准备并不代表云端提交。
- `run` 和 `receive` 再交付 `final.mp4`、`final.srt`、媒体报告与 `review-frames/`。在 `--jobs 1` 到 `--jobs 4` 下按镜头做检查点。中断后沿用同一 `--cache` 并给新 `--out`。输入、计划或引擎内容变化会使旧缓存失效。高分辨率真人片的帧缓存可能很大。
- `run.json` 中的 `rendered` 仅指成片写出，`review_required` 表示还有意见，`blocked` 要先处理失败。`qc_report.json` 的 errors 与 warnings 分开看。`--review fix` 可能产生 `revision/`，以 `run.json` 的 `video` 与 `master` 配对。改后重听声音。
- 想手动检验某个帧号时，运行 `python3 -B "$K/scripts/cut.py" render 初排/plan.json 试帧 --stills 91,92,394,395`。仅限已绑定声画、包含这些帧的计划。例子中的帧号来自知识猫教程。
