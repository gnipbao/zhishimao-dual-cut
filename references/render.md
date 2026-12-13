# 运行与修改

脚本用 Python 3.10+、NumPy、FFmpeg/ffprobe（libx264、drawtext、ebur128）、Node.js 20+ 和 @napi-rs/canvas。macOS 用 Homebrew 的 fontconfig 查找系统中文字体。Linux 需要 fontconfig 和 Noto CJK。其他系统用 WSL 或给 fc-match 安装有效中文字体；只有 macOS 的 Vision 遮罩工具需要 clang 与系统图像框架。先检查已有工具。无须安装无关的上游动效库。

在 Skill 目录执行依赖检查和短片。优先使用本地已经安装的 Node 依赖及 NODE_PATH，也会检测桌面 Codex 自带的画布库。也可以让 Codex 在工程副本执行下面的安装。

```sh
python3 -m venv .venv
.venv/bin/python -m pip install numpy
npm install --no-audit --no-fund
.venv/bin/python scripts/cut.py test demo.mp4
```

测试会创建一个 4 秒、720×1280 的测试信号，含动画、合成声音、SRT 及 qc.json。文件命名冲突请换新文件名。命令行示例里的 python3 使用有依赖的解释器。

```sh
python3 scripts/cut.py inspect A.mp4 scan-v1
python3 scripts/transcribe.py A.mp4 words.json --model /path/to/local-model
python3 scripts/cut.py rough keep.json rough-v1.mp4
python3 scripts/make_matte.py rough-v1.mp4 person.mkv
python3 scripts/cut.py check plan.json
python3 scripts/cut.py render plan.json final-v1.mp4 --cache .frames
```

inspect 会输出探测结果、12 格关键帧和有声素材的低声区/响度。transcribe 是可选项，需要 faster-whisper 与本地模型，允许下载时才加 --allow-download。词时间是候选值，尤其要复听方言、数量、否定和人名。rough 使用原声、等速、有序、不重叠的保留帧区间。换场有 5 毫秒音频淡入淡出。无变速重排、分轨或复杂转场假设。正片来自 Cutting Room 时通常从 inspect 和 check 开始。

keep.json 例子，源片至少 5 秒，跳过 2 到 3 秒。

```json
{"source":"A.mp4","fps":24,"keep":[[0,48],[72,120]]}
```

所有路径相对于 JSON 所在目录。所有视觉事件使用**从零开始、左闭右开**的整数帧；音效 at 与回送延迟用秒。画幅自动等比居中填充；人不居中时提前重构画幅。可变帧率先规整。示范 4 秒 plan.json 如下。

```json
{
  "source":"rough-v1.mp4","fps":24,"width":1080,"height":1920,"frames":96,
  "cuts":[48],"accent":"#ffbf53","subtitleY":0.79,
  "events":[
    {"kind":"type","text":"这一秒","start":0,"end":38,"y":0.25,"size":0.16},
    {"kind":"push","start":20,"end":48,"scale":1.06,"y":0.36},
    {"kind":"metric","value":24,"unit":" fps","sourceNote":"项目帧率","start":48,"hit":60,"end":96,"y":0.56,"size":0.18}
  ],
  "captions":[[0,47,"删一个停顿"],[48,96,"保留完整的一句"]],
  "effects":[{"type":"tick","at":2.5,"db":-21}]
}
```

- 横纵位置 x、y 是画幅比例，文字 y 为基线。size 为短边比例。type 是逐字入场，delay 是每字间隔帧数。behind 需要顶层 mask 指向与 source 同步的人像灰度片，语法同 type。target 用 radius 画圈。underline 用 text 划线。list 传 items 字符串数组、step 帧距，建议 x=0.17。metric 支持 from、value、unit、places、hit、sourceNote。pulse 扩散，push 推近，wipe 单色擦过。push 不得越过 cuts。
- 源片有字则不要再给 captions，或取干净主轨。字幕支持手动换行。voice 替换原声，music 配合 musicDb 和 duck 自动闪避。echo 是 [原声片段起秒,止秒,延迟秒,增益dB]，新位置应留足空白。音效类型为 sweep、impact、tick、drop、connect、send、return、paper、chime、dial、shutter。db 为峰值 dBFS，pan 为 −1 至 1。最终响度 lufs 默认 −15。限制器先保护峰值，成片响度以测量为准。
- 运行 render 时可加 --scene 指向自行审核过的本地 CommonJS 文件。它会执行代码，不能从陌生计划自动加载。导出 async function paint({g,i,W,H,F,src,asset,text,photo,matte,...})，i 是帧号，g 是 Canvas2D，src 是当前帧；await asset('mask',i) 取得蒙版，matte(src,mask) 盖回人物。额外视频按 media 对象里的命名用 asset(name,index) 读取。customCaptions=true 时由场景绘字，依旧从 captions 输出 SRT。内置效果在 paint 之后，人物背景字和推近在之前。动作必须用帧号计算。
- 短片逐帧缓存 JPG 可能占用数百 MB。未给 --cache 时退出即清理。长视频分段处理，保留片段起点和声画对应。先小段检查，再渲染全片。对照时左右切点、字音和总长保持相同。


## 从自己的字幕起步

```sh
python3 scripts/draft.py rough-v1.mp4 rough-v1.srt plan.json --size 1080x1920
python3 scripts/cut.py check plan.json
python3 scripts/cut.py render plan.json finished.mp4 --cache .frames
python3 scripts/compare.py rough-v1.mp4 finished.mp4 proof.mp4
```

draft 也接受 transcribe.py 输出的段落 JSON。时间码必须来自当前粗剪，工具只负责换算成帧。初始 events、effects 为空，由 Codex 在试听后挑动作。对照要求两条轨道共享剪点和时间基准，默认只听成片声音。需要专看画面变化时给 compare.py 加 --audio before。相同长度不能自动保证同一句话对上了，必要时先查音频峰值或口型。


也可以用 [知识猫 · 像素演播室](pixel-studio.md) 内置风格。已有字幕加 --style pixel-studio 即可生成可改的分镜表。
