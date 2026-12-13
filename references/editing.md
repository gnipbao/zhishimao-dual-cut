# 口播剪辑、动效与声音的四份参考

2026 年 12 月 12 日核对。下文把仓库说明和本项目的设计建议分开。只阅读了公开文档，没有安装、执行、复制上游脚本或打包第三方素材。示例数值用于起步，应用到新素材时先按实际帧率、语速与响度修正。

## 先挑方法，再挑工具

| 参考 | 上游提供的线索 | 在这套流程中如何用 |
| --- | --- | --- |
| [agent-video-editor 的口播配方](https://github.com/kmilo93sd/agent-video-editor/blob/main/skills/editing-videos/recipes/talking-head.md) | 同句多遍时按重音和信息完整度挑选。留换气，检查眨眼和手势。 | 把重说、找词、反问、笑点标在不同区段。删之前比较接缝两侧的头、手和道具。 |
| [Motion-graphics-skill 的工作流](https://github.com/mattypark/Motion-graphics-skill#usage) | 语音定时、分镜、局部预览、全片混音。提供五档剪辑强度。 | 开工前定一档，先试做最难的 5 秒。关键帧检查排版，再正常倍速看动势。 |
| [claude-video-effects 的示例](https://github.com/Vibha-Ramprakash/claude-video-effects#the-56-effects) | 人脸跟踪、人物遮挡、词上推近、前后滑动比较。作者说明基础版本保留原声，字幕与声音需另做。 | 人像前后分层把空间做出来。头发边缘不稳定时，改移到肩侧的负空间。 |
| [podcli 的工作方式](https://github.com/nmbrthirteen/podcli#what-you-get) | 按画幅重排，支持词级对齐、四类字幕和人脸跟随。确定画面里有脸与判断谁在发言是不同任务。 | 中文用意群断句，保留完整数字与单位。多人说话先核对发言者，存疑时保留双人景。 |

## 口播怎样落刀

1. 转写保留原片时间。人名、专有名词、价格和数量逐处复听，列成校对词表。把清楚的那一次说法放进主轨，遇到改口更正先找出最终意思。保留否定、条件、数量级和归属。
2. 先做只听声音的粗剪。重说可以整句去掉。句间找词过长时，先试留 0.2–0.4 秒，再与原长比较。反问、意外答案、情绪停顿依照表演决定。此区间是[口播配方里的经验值](https://github.com/kmilo93sd/agent-video-editor/blob/main/skills/editing-videos/recipes/talking-head.md#pacing-and-cuts)。
3. 从主轨重建成片时间。原片保留段为 [a,b)，其成片起点是 c，原片中 t 的事件重定位到 c + (t − a)。只适用于等速段。变速片段需要除以播放倍数。被删词的图形一同删掉。跨段字幕拆开，以免旧时间轴上的半秒偏差累积。
4. 跳剪时先找动作连续的接点。说完才低头的片段，可以让声音先接下一句，画面多停留在上句提到的物件上。拿人物的后一口气试接，观察切回脸的那一刻是否自然。若还有原地闪跳，换一次明确的景别，前提是来源分辨率足够。
5. 锁住对白后再出逐词表。建议每个事件存成片起止帧、关键词帧、视觉作用、图层、遮挡区域、音效和所用素材。原片时间另留一列，方便给 Renoise 做二次调整。

## 让观众看见剪辑

[图形与字幕规则](https://github.com/kmilo93sd/agent-video-editor/blob/main/skills/editing-videos/references/graphics-and-text.md#anchored-to-speech-never-empty)要求图形尽快有内容，各行跟着实际语音进入。下面的动作节奏是本项目建议，按 24 fps 举例。

| 台词或动作 | 画面执行 | 验收 |
| --- | --- | --- |
| 提问后揭晓答案 | 先保留人脸、显示问题。答案词帧 K 才出现含答案的字或图。让底色或装饰线在 K−2 帧起动，K+4 帧稳定。 | 停在 K−1，单看画面猜不出答案。 |
| 强调一个判断 | 以人像遮罩分出前景，把关键词排在肩膀后侧。中性句保持不动，重音时单词从 94% 放到 102%，再回 100%。 | 抽取前、中、后及转头帧。眼嘴无遮挡，头发不闪，字义完整。无可靠遮罩时做旁排。 |
| 出现真实数据 | 以数据图形代替整屏口播复述。数值、单位和范围同时到位，真实比例与口播数字相符。 | 读者暂停能看清来源。未经核实的数不进入图形。 |
| “第一、第二、第三” | 三行共用一根基线或对齐边。听到每个序号才填入相应行，已读行降低明度。 | 每行都能读完。没有空卡先等几秒的现象。 |
| 前后对比 | 先锁同一段原声与同一画面位置，再沿播放头扫出后一版。只强调变化区间。 | 复核新旧两版其他画面的差异、长度和音轨。静音看一遍也能指出变化。 |

普通字幕负责传达原意，强调字只承担结构和重点。若同一时刻有三层文字，先删重复标题。中文按语义和实际像素宽度断行，不直接套用英文字符数。每组保留一个锚点，逐词高亮只改变颜色或遮罩，整句不跳位。若有烧录字幕，先索取无字母版或在同一条字幕轨替换，避免再叠一层。

## 混音先算差额

[声音设计参考](https://github.com/kmilo93sd/agent-video-editor/blob/main/skills/editing-videos/references/audio-and-sfx.md)给出对白轻降噪、铺现场底声、音乐闪避和输出复测的思路。[音频素材目录](https://github.com/kmilo93sd/agent-video-editor#audio-library)把点击、提示、出现和重击等分组，提供各文件的实测信息。

- 先在普通说话段测人声与同长度配乐的响度。对白约 −16 LUFS，音乐约 −12 LUFS，目标为比人声低 20 LU 时，配乐在对白下应到 −36 LUFS，合计约降 24 dB。例子可用静态 −18 dB 加说话时动态 −6 dB。再听人声与音乐是否打架，别额外再扣一轮。
- 在两个词之间的短空隙里，音乐别立刻弹回来。先试 30 毫秒压低、400 毫秒恢复，再按节拍听。补镜原声默认独听，和动作无关的碰响单独关掉。
- 一次明确动作挑一个主音效。碰撞声对准真正接触帧。柔和转场可以提前起风，在新画面落定时收尾。写上哪一帧触发、哪一层应该静音，方便只换一处。
- 本项目可先以整片 −14 LUFS、真峰值不高于 −1 dBTP 为起点。按目标平台或客户规范调整。编码为 AAC 后再测一遍。相对响度、瞬时峰值和整片响度分开报。

## 源项目与使用边界

- [agent-video-editor 的许可说明](https://github.com/kmilo93sd/agent-video-editor#license)将文字和代码标为 MIT。音效与音乐、图形另有两个清单，使用前核对[音频来源](https://github.com/kmilo93sd/agent-video-editor/blob/main/skills/editing-videos/library/LICENSES.md)和[图形来源](https://github.com/kmilo93sd/agent-video-editor/blob/main/skills/editing-videos/graphics/LICENSES.md)。仓库列出的梗图风险说明不等于对原图的授权。
- [Motion-graphics-skill 仓库署名](https://github.com/mattypark/Motion-graphics-skill#author)写明 All rights reserved。本项目只总结流程，独立编写实现。
- [claude-video-effects 使用说明](https://github.com/Vibha-Ramprakash/claude-video-effects#licence-free-to-use-not-to-resell)标为 PolyForm Shield，并称客户片可用。但同一主分支的 [LICENSE 文件](https://github.com/Vibha-Ramprakash/claude-video-effects/blob/main/LICENSE)和[原始许可文本](https://raw.githubusercontent.com/Vibha-Ramprakash/claude-video-effects/main/LICENSE)写的是 PolyForm Noncommercial 1.0.0，限制商业用途。两处有冲突。合作项目建议只独立实现通用的遮挡、遮罩和人像分层技术，避免移入该仓库的代码、资产与提示文本。需要直接使用时先向作者核实适用版本与授权。
- [podcli](https://github.com/nmbrthirteen/podcli#license)标注 [AGPL-3.0](https://github.com/nmbrthirteen/podcli/blob/main/LICENSE)，另提供商业许可渠道。本项目借鉴工作方法，独立实现字幕、构图和质检。
