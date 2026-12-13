# 知识猫双工剪辑 · v3.0（三轨分治：人物故事 + 商业干货 + 像素演播室）

一份 Skill 统一管理口播删留、剪辑室交接、三类原生帧渲染引擎与 Gemini × Codex 视觉双工复检：

- **`archive-story`（`archive` / `archive-draft` / `archive-scan`，人物传记 / 情感故事口播首选）**：面向明星恋情、人物故事、事件档案与人工范片精修。支持 Apple Vision 半墙软抠像（保留真实沙发与房间光影）、176px 柔和拼接双屏、无黑边同源柔焦画框、多图成长拼贴 `grid`、垂直光学柔光 `flare` 转场、黑胶旋转唱片 + 悬浮滚动歌词 `record`、素材防倒转 `rotate`、`cam.move` 呼吸微推与双层光学投影排版；**严格禁用**商业小人展板、PPT 列表框与聊天气泡。
- **`--engine commercial-guru`（兼容别名 `commercial-head`，商业认知 / 财经干货口播首选）**：由多条人工精剪商业口播标杆实证提炼，支持人像前景抠像（`behind_hero` 人后巨字、`person_front` 半墙人前图后、`cutout_stage` 白描边抠像小人展板）、`split` 50/50 动态双屏（字幕自动居中缝）、`pip_focus`/`pip_stack` 同源模糊圆窗卡（严禁克隆主播人脸给第三方评论者）、`broll_blur` 无黑边 B-roll、`staircase` 防复读阶梯弹字、干脆景别跳切与商业人声润色（`-14 LUFS` / `≤ -1.0 dBTP`）。
- **`--engine pixel-studio`（虚拟像素猫 / 代码拆解演播室）**：黑白像素知识猫四指关节手势、图片飞入时间线、2.5D 翻窗、动态连线、数字揭晓与 3D 八卡环绕。

## 第一次使用

把 `zhishimao-dual-cut` 安装到全局技能目录（`~/.codex/skills/`、`~/.gemini/config/skills/`、`~/.agents/skills/`）或项目 `.agents/skills/`，确认下一层直接是 `SKILL.md`。

```sh
python3 -B scripts/dual_cut.py doctor
python3 -B scripts/dual_cut.py demo --jobs 2 --out 样片
```

## 三赛道快速上手

```sh
# 1. 人物故事 / 情感纪录片口播（archive-story）
python3 -B scripts/dual_cut.py archive-draft 粗剪.mp4 字幕.srt --bank 素材库.json --mask matte.mkv --out 工程
python3 -B scripts/dual_cut.py archive 工程 --out 初检 --check
python3 -B scripts/dual_cut.py archive 工程 --out 精修成片

# 2. 商业认知 / 财经干货口播（commercial-guru）
python3 -B scripts/make_matte.py 粗剪.mp4 matte.mkv
python3 -B scripts/dual_cut.py draft 粗剪.mp4 粗剪.srt --engine commercial-guru --mask matte.mkv --card 资料1.jpg --out 初排
python3 -B scripts/dual_cut.py run 初排 --out 商业成片 --jobs 2 --compare --review audit --attach-frames

# 3. 虚拟演播室 / 知识猫拆解（pixel-studio）
python3 -B scripts/dual_cut.py draft 粗剪.mp4 粗剪.srt --engine pixel-studio --out 初排
python3 -B scripts/dual_cut.py run 初排 --out 第一版 --jobs 2 --compare
```

## 参考文档与自测

- [人物故事与实拍资料剪辑（`archive-story`）](references/archive-edit.md)
- [商业真人口播高级网感规范（`commercial-guru`）](references/commercial-talking-head.md)
- [Gemini 初排和 Codex 视觉二审协议](references/dual-channel-protocol.md)
- [安装依赖、原片删留、旧工程、配音与完整命令](references/pipeline.md)
- [动效设置与镜头表](references/pixel-studio.md) · [轨道连线、倾转和图片飞入](references/spatial-edit.md)
- 运行离线全量回归测试：`python3 -B scripts/selftest.py && python3 -B scripts/test_pipeline.py && python3 -B scripts/test_archive.py`

代码沿用 [MIT](LICENSE)。内置 Three.js 遵循[随附许可](vendor/THREE-LICENSE)。自带字体、人物、素材、音色及外部服务按各自授权使用。
