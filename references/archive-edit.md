# 人物故事与资料片剪辑

剧情靠两人互动、旧影像、舞台、工作过程或历史事件推进时，先建立与台词对应的镜头表。优先还原参考片在相同一句话上的处理。真人讲述、前后景合成、分屏、资料独占画面，各自的时长由内容决定。销售解说的主播在场率不套给人物故事。

## 先看懂范片

```sh
python3 -B scripts/dual_cut.py archive-scan 参考.mp4 --step 2 --out 拆片
```

扫描在本机运行。按 `grid-*.jpg` 和 `regions.tsv` 找开头、情绪翻转、资料接管画面、高潮和收尾。上区变而中区不变，可能是人物身后的图片变了。下区单独变化，可能是分屏里的视频。手势、闪光、字幕也会产生峰值。对这些地方密集抽帧，单独听主声、音乐、停顿和拟音，填 `review.tsv`。用同一台词定位旧版和参考版，片长不同不可直接拿相同秒数并排。

落笔时给每个关键意群记一行。谁和谁在做什么，观众需要看到哪个动作或哪份物证，谁必须露在画面上，资料哪一帧进出，声音怎样接。两个名字先后出现可以是两次构图变化，换图时保留同一段原始表情。讲争执、牵手、合奏、夺冠这类关系或动作，优先找同框或连续动作。单人像能交代身份，不能证明两个人一起做了某件事。遇到画面缺口就回主播，或者明确作为比喻。先把概念说清楚，再用特效。

- 参考片默认只分析。获得本次取用许可后，逐帧查选段边缘、过渡帧、字幕、角标、热区和人脸，保留原始时刻、裁剪框和出处。不要把原字幕、模板衔接或原混音连带送进成片。用户提供的参考片里可能有第三方画面，单独标记未核实的许可。素材只进入项目。
- 不要把后来婚礼当作订婚现场，或把别首歌的表演说成正在介绍的曲目。资料有时间差就错开画面或加准确注释。专名、年份回听校正。对不能证实的动机与传言，保留限定语，必要时舍去。
- 转场优先依动作或视线。让人物出画的横素材用 `pan` 跟随主体。高亮爆闪先看连续几帧的亮度变化，单帧检查不足。照片的推拉、唱片转动和真人动态影像分开统计。重复素材要能说明前后呼应。
- 音乐单独写或取得授权。语气转折处可抽掉鼓点、改变配器或保留自然停顿。不要把原来的商业配乐或别人的口播留在主轨。用户明确要求在线生成时查当次工具、授权和计费，普通资料片可以全部离线完成。

## 本地运行

运行需要 FFmpeg、FFprobe、Fontconfig、Python 3.10+、NumPy、Pillow 与 OpenCV。用 `doctor` 看 `archiveRender`。默认匹配苹方、宋体、楷体及 Baskerville，亦会尝试 Noto CJK 等字体。可用 `DUAL_CUT_FONT_SANS`、`DUAL_CUT_FONT_SERIF`、`DUAL_CUT_FONT_BRUSH`、`DUAL_CUT_FONT_TITLE`、`DUAL_CUT_FONT_LATIN`、`DUAL_CUT_FONT_ROMAN`、`DUAL_CUT_FONT_ITALIC` 指向本地字体文件。换机器时抽查简体字和英文弯引号。

输入为已剪好的无烧字 9∶16 恒定整数帧率主轨和该版 SRT。原片先按主手册做删留，保留原声。已有原始帧剪口表也可以直接组多段 `cuts`。模板见 [素材表](../templates/archive-bank.json)。把表里的样例名称、许可和文件换成项目数据。表内的素材路径相对于表所在目录，只读该目录内的文件。每次使用新的输出目录。

```sh
# 仅在需要人像遮挡时使用 macOS Vision
python3 -B scripts/make_matte.py 主轨.mp4 前景.mkv
python3 -B scripts/dual_cut.py archive-draft 主轨.mp4 主轨.srt --bank 素材库/素材表.json --mask 前景.mkv --out 人物工程
python3 -B scripts/dual_cut.py archive 人物工程 --out 审核 --check
python3 -B scripts/dual_cut.py archive 人物工程 --out 试片 --range 0 150 --width 540
python3 -B scripts/dual_cut.py archive 人物工程 --out 正片
```

无前景分层可省略 `--mask`，自动选择分屏或完整画面。已有同版混音，初排时加 `--mix 终混.wav`，否则保留主轨音频。节目主轨已经有字幕时，优先重取无字版。`--no-subs` 关闭普通口播字幕，仍保留镜内标题、唱片字样和人物标签。预览区间是全片帧号，含入不含出，例如 30 fps 的前 5 秒是 0 到 150，片长更短就用总帧数。

## 匹配和返修

`assets` 在素材表里以唯一键索引。每项含 `file,kind,role,source,rights`。可加 `credit,url,licenseUrl`。来自参考片的干净区域在检查完毕后另标 `referenceCrop: true`、`scope: "project"`、`checked: true`。这些字段是人工记录，脚本不会判定权属、人物身份或自动清除旧字。

- `kind` 使用 `photo` 或 `video`。视频与主轨帧率须一致，提前精切并静音，合成时不读其音轨。`role` 可选 `couple, wedding, portrait, performance, interview, action, metaphor, record` 或明确的自定义用途。
- `terms` 是实际台词中的几种连续说法，匹配时略过空白、标点和大小写。较长的词优先，同样长度可用 `priority` 调整。同一镜头用作回忆或照应时用手排。`placements` 先执行，`cue` 按字幕从 1 数，`cues` 控制占用条数，`offset` 为相对入点的整数帧，`length` 为最多使用帧数，`in` 是补镜入帧。未匹配处保留主播。视频不够时，自动选段会缩短或跳过，手排要求越界时会报错。
- 自动模式优先把早期人物放到人后，有动作的素材进分屏。对全屏、画幅、停顿和关键揭晓有特定需要，用 `layout` 明确选择。初排只复制采用的素材和所需主轨到新工程。先看 `placements.json`、`scenes.tsv` 和 `coverage.json`，再改工程内 `plan.json`。换了内部剪点必须同步重做遮罩、字幕、配乐与触发帧。
- `archive` 读取 `format=dual-cut/archive-1` 的工程。以 1080 × 1920 为坐标系。`cuts` 是连续的同期声切片，含 `start,end,src,offset,matte`，其中 `offset` 是在该切片和其遮罩中的同一帧号。无 `src` 的纯音乐区间只能用独占画面的镜头。`audio.mix` 是全片等长、48 kHz PCM WAV，可另外配置 `dialog,score,fx` 供 `--track` 选择。`captions` 的 `text` 是 SRT 原话，镜内已完整承担的部分可在 `display` 中省去。分屏时把字幕移到两个视线之间，避开嘴和关键动作。
- `scenes` 是连续覆盖全片的画面段。时间独立于同期声切口，一个资料段可盖住多个跳剪。必填 `start,end,mode,role`，使用素材时加 `media` 键。照片推拉用 `move: [1,1.04]`。取景用 `anchor: [0.5,0.35]`，表示多余宽高分别在左边和上面裁去的比例。`pan: [[0,0.3],[0.5,0.5],[1,0.7]]` 令取景沿时间向右。检查动作入、中、出三处，可加 `dissolve` 或 `flash` 指定短过渡帧数。

| mode | 画面与要调的字段 |
|---|---|
| cam | 主播原景，`zoom` / `move: [z0, z1]`（轻呼吸推拉，防 6s+ 静止呆板）与 `cameraAnchor` 决定重构图 |
| behind | 半墙留沙发人前图后，`solid` 与 `bottom` 规定背景渐隐位置，`mark` 给人物或场合标注（严禁前景人头遮挡背景人脸/文字） |
| split | 上下两路活动画面，`top`、`feather`（默认 176px 软羽化无硬白线）、`captionY` 配合避让 |
| frame / full / film | 同源模糊延展（无黑/灰死边）、全出血、快切胶片。含双人的横照片常用 frame 保住左右两张脸；素材支持 `rotate: 90/-90/180` 自动扶正 |
| grid | 多图成长演变拼贴（如 `成长史`），`items`、`cols`、`move: [0.94, 1.10]`、`roomMargin`、`title` |
| record | 人后旋转黑胶唱片 + 唱针，支持 `song`、`artist`、`palette` 与 `lyrics`（头顶右上留白区柔和滚动真实歌词，严禁被发丝切字） |
| pair | 两张对照照和主播圆窗，`other` 为第二张，`words` 含两项，`lead1,change,lead2` 为段内揭晓帧 |

另支持光学转场与情绪字阶：镜头可加 `flare`（纵向柔和白光斑开篇转场）、`flash`、`dissolve`（跨强反差画面建议 `≤ 6` 帧，防双曝光残影）；字幕支持 `sans`/`impact`/`verse`/`promise`/`formula`/`word`/`closing`/`end` 双层高斯柔影情绪字阶。

导出后先听，再看。对长片按每个字幕和每段资料取一帧，另看切入与退出边缘。核对 AAC 终混、连续帧、时长、峰值、片尾和实际手机尺寸。对比文件只用一条同期声，按同一句的原片帧号配对。若两个版本语速不同，改用分句切换或静帧对照。报告区分画面来源、口播来源和实际完成的生成任务。
