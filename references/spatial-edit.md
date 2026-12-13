# 知识猫 · 空间动效模板

镜头计划按整条成片的帧号，从 0 算起，入点包含、出点不含。缩放或换片前先锁口播。以下示例均相对 Skill 根目录执行。技术依赖见 [运行说明](render.md)。

## 先看一段

```sh
python3 -B scripts/cut.py check assets/flight-lab.json
python3 -B scripts/cut.py render assets/flight-lab.json 动效小样.mp4
python3 -B scripts/cut.py render assets/flight-lab.json 只看飞入.mp4 --span 0:148
python3 -B scripts/cut.py render assets/flight-lab.json 看线头 --stills 322,351,375,399,422
```

前两条直接用内置角色绘制，不联网。试片包含演示字幕和声音提示，没有旁白。--span 保留整个工程的动画时钟，只导出所选帧与对应声音。SRT 会截断并归零，技术报告的动作和声音元数据仍按完整时间线列出。--stills 与 --span 只能选一种。换新输出名即可保留旧版本。

## 图片飞进剪辑软件

```json
{
  "kind":"monitor", "start":0, "end":156,
  "title":"剪辑软件", "subtitle":"图片", "badge":"入轨",
  "cameraMove":{
    "entry":"library", "connections":28,
    "landings":[14,24,34,45], "featureCells":[0,1,2,3],
    "angle":1, "zoom":1, "shutter":0.5,
    "sequence":[0,1,3,2,1,3]
  }
}
```

- 在 studio.cards 按顺序提供图片或视频帧。设置 clip、label、at 和 fy。at 是素材秒数，fy 是竖向裁切中心的相对值，取 0–1。长画面裁成横图时，按人脸或物体位置调整。预览、素材格、飞行卡和目标片段共用来源。画面中的软件用于讲解，不能用作产品操作实录。
- entry 取 library 时图片从左上素材库起飞，取 edge 时图片从画外掠过播放器。线头绑定素材库与语义归属。最多使用前七份画面填入编辑器素材库，短序列循环。无任何素材时使用本地绘制的 6 个练习画格。
- 四个 featureCells 指向主视频轨上八段中的四段，从 0 数。对应四个 landings，表示落定时刻。这个参数只在 monitor 中使用相对时标，整个镜头映射到 130 个单位，绝对位置为 start + round(单位 × (end − start) / 130)。常规 130 帧版本里分别是第 14、24、34、45 帧。其余镜头事件用全片绝对帧。
- 内部 0–49 先填轨，45–54 推近，64–82 俯转，76–105 升起各层，106–129 穿行。相机同时改变焦点、俯仰、偏航和滚转。图块与背景采用深度缓冲和透视校正，角度变化时按运动方向做快门采样。可用 shutter=0 检查动作，不会给静止的字加糊。
- connections 取 0–64，限制同时出现的辅助导线，不包含四个主图。sequence 取素材索引数组，控制播放器画面次序。angle 是相机俯仰幅度倍数，范围 0.6–1.1。zoom 是镜头推近倍率，范围 0.65–1.25。先以 1 开始。不要把立体拆层替换为几张小图片横移。
- 验收时逐帧看原位置、离开屏幕平面、空位、落位和落位后的图。主图要认得出来。轨道上的片段不能在它落下前重复出现。翻转时检查近边、远边、侧厚与文字方向。快进退的时候先看原速，再看慢放。

## 代码和时间线的五条连线

```json
{
  "kind":"link", "start":194, "end":483, "brand":false,
  "wires":{
    "names":["知识猫","举手","键盘","转身","Theme"],
    "lengths":[2.3,1.9,2.0], "changeTo":3.5,
    "hits":[328,322,334,340,346], "changeAt":391,
    "turn":true, "size":1.12
  }
}
```

- names、hits 的次序固定为字幕、画面一、画面二、画面三、声音。hits 是五条线的起动帧，可以交错。旧版五个 cues 会在未给 hits 时生效。wires.turn 会将下方素材窗绕竖轴翻成代码。轻量示例只写 kind、start、end 也能看默认五线。
- lengths 的单位是秒。第一段从原时长变到 changeTo，后续画面的起点、中心、路径和端点共同移动。移动前后都要落在 8 秒演示尺内。size 取 0.6–1.7，改变端点和线的粗细。名称过长先缩短，保留唯一识别信息。
- 下方名称锚点取排版后的字形宽度。上方锚点来自布局函数计算出的片段边缘。两端使用相同的相机投影。三次贝塞尔路径按弧长显露，落点有圆点，回传时有沿线高光。这是教学示意用伪代码，不能把画面上的代码直接当作 SDK。
- 相邻 timeline 和 code 自动绕竖轴翻面。设置 flip=false 可关闭。gallery 收为一排后接 assemble，可用 landAt 指定六张图片落入视频轨的全片帧号。后续接 export 时沿用完成的画面，直到文件图标收拢。必要时先关字幕检查素材匹配。

## 知识猫手势

```json
{"kind":"host","start":68,"end":146,"gesture":"off","action":"point","hand":"left","at":91,"until":129}
```

action 取 rest、point、palm、both、thumb、wave、type。hand 是观众看到的 left、right 或 both。at 控制手势形成帧，until 控制放下。ready 负责一开镜手已经举着，hold 将结束动作留到下一镜处理。起手预留约 13 帧，先抬肘，后翻掌，最后打开食指。举手时检查袖口、指节、拇指、掌垫和脸部之间的遮挡。手势中途不能切回硬直的默认姿态。

spin 可以跨镜头。相邻两镜用相同全片帧范围，例如 [258,283]，并保持相同景别与主体位置。leadLine 是从抬起的手引出的标尺起止帧。近景键盘使用 camera=keys、action=type、gesture=off，拍摄一段补镜时关闭字幕与角标。与真人或客户相关时，优先采用与内容直接相关的真实插入镜头。

## 教学镜头

lesson 的 topic 对应一项独立演示。cues 是严格递增的全片帧号。根据实际口播分配，不直接套用试片时码。在 assets/pixel-studio.json 可查数量。

| topic | cues 的含义，按次序 |
|---|---|
| question | 开始、剪口、强调词、提问、指向。range 为 [起秒,止秒,词所在秒] |
| tracks | 画面、声音、字幕、播放头、看见、听见、时间线、合拢、解释、翻面、结尾。需要双窗联动时设 pairAt 和 wires，切换后由双窗接手 |
| mapping | 预备、入点、出点、提起、落位、提问、被减数、减数、答案、错误放置、差值、收尾。range 同上 |
| snap | 人声出现、切除、重建时钟、字幕、动作 |
| retake | 先听、第一遍、另一遍、改口、结论。lines 两句话，label 是第二句里要核对的字 |
| seam | 再看、准备、合拢、手势、故意跳变、定格、倒带、复位、拆开、拉动、听声、收束 |
| rotation | 窗口、蓄力、侧转、薄边、翻面、停稳、重放、起步、重音、读清、回溯、退回、标记。位置 8、9 应相差 pre，turnFrames 必须比 pre 大 |
| output | 开场、画帧、排开、合声音、封装 |
| checklist | 三个提示词、末行动作、片尾 |

字幕默认直接全亮。切口需要淡入时设置 studio.captionFade 为 1–8 帧。studio.focusAt 用从 1 开始的字幕编号映射全片帧。默认仅延迟强调色，普通字幕保持连续。只有确需悬念时，才把对应编号放到 hideUntilFocus，或把答案拆成独立字幕。掌握提前量用 [时间映射与复核](dual-review.md) 的 anchors.py。

## 适用范围

这份模板主要解决知识口播、操作讲解、图片补镜和解析类动效。外部剪辑软件的界面、人物蒙版、实拍素材和声音转写仍需单独取得。不会自动读取其他软件的图层、保证所有题材一键复刻或把本地代码装到云端。

## 维护时复测

```sh
python3 -B scripts/selftest.py
node scripts/test-geometry.cjs
```

第二条需要按运行说明装好 @napi-rs/canvas 或设置相应的 NODE_PATH。测试会把首段时长先变长、再变短，检查后续片段与端点的位置。也会检查四张主图的落位、三个素材层的纵深及翻面方向。显示器和时间线均为代码绘制的教学示意。
