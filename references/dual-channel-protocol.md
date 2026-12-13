# 编排、复核与返修

## 什么交给谁

| 阶段 | 可用输入 | 交给下一步的东西 |
|---|---|---|
| Gemini 编排 | 反重力中已获授权并能查看的素材，或命令行明确发送的字幕、时码 | 原片删留、保护项、需回听处、镜头建议 |
| Renoise Cutting Room | 经确认的时间区间、真实素材、任务单 | 剪后干净主轨和同版字幕。查询或创建项目由当前客户端负责 |
| 本地 Motion | 主轨或 Fish 干声、统一帧计划、选定素材 | MP4、SRT、审片图板与技术报告 |
| Codex 独立复核 | 分镜、剪辑参数、实测摘要，按授权另附静帧 | 具体镜头、帧号、原因、建议或受限补丁 |

自动机检是本地 Python 和 FFmpeg 的结果。模型是否参与，以 `run.json`、对应响应和宿主记录为准。若本身就是 Codex 且未另启一个审片进程，要写明自查。

## 反重力与 Gemini

在用户已同意处理相应文字的前提下，任选一个位置请求 Gemini。命令示例在 Skill 目录运行。

```sh
python3 -B scripts/dual_cut.py draft 原片.mp4 原片.srt --original --gemini --out 删留候选
python3 -B scripts/dual_cut.py prepare 分镜.json --gemini --out 动效候选
```

第一条仅将原片字幕、帧率、时长与帧号交给 `agy`，得到 `decisions.json`。第二条对已有分镜建议动作、手势和落点。两者都不附原视频或音频。默认请求 `gemini-4-neon-high`，可用 `--gemini-model` 明确指定现有账号支持的型号。代理若在反重力里另外查看了真人素材，记录实际内容和证据范围。没有可用客户端时可自行依据原片做表，再用 `--decisions` 或 `--advice` 导入。不要把本地规则生成的初稿归给 Gemini。

## 独立二审

```sh
python3 -B scripts/dual_cut.py run 初排 --out 第一版 --jobs 2 --review audit --attach-frames
python3 -B scripts/dual_cut.py receive 初排 --base 干净主轨.mp4 --out 回片版 --jobs 2 --review fix
```

以上是两种输入场景。`--review audit` 只听取意见。`--review fix` 允许本地程序按白名单改副本。默认请求 `gpt-6.3-astra` 与 `ultra`，按需要显式设置 `--model`、`--effort`。只读调用，失败后不自动改用其他模型。审片输入来自 `plan.json` 的部分动效字段、`storyboard.json` 的选定文字和时码、`qc_report.json` 的检测摘要。`--attach-frames` 额外包含至多 72 个抽样帧的图板。静帧无法验证整段运动、说话起音或混音，必须另听声音、看连续画面。

```json
{
  "summary":"根据已复听的起音位置延后答案",
  "verdict":"revise",
  "findings":[],
  "changes":[
    {"id":"s04","field":"revealAt","value":"520","reason":"画面、字幕和提示音同时揭晓"}
  ]
}
```

完整格式见 [复核数据格式](../templates/review-patch.schema.json)。例子是合成练习，实际须填有效的镜头编号和帧号。可用 `--review-json 复核意见.json --review fix` 读已审核的离线建议，不会因此调用模型。`--advice` 用于出片前的同格式建议。`--review-json` 用于第一版出片后复核。

- `action`、`hand` 绑定可动的知识猫主持镜头。`pan` 选择 `none/in/out`。`muteSfx` 只接受字符串 `true`。`hit` 调整已有手势节拍，`revealAt` 调整通用 `reveal` 的揭晓帧并同步答案字幕、高亮和同帧音效。所有值为字符串。不能用补丁替换文件路径、改原话、执行外部代码或重剪主声。
- `needs_review` 留待判断。原意、语气、证据、剪口、单独编排的 `episode` 及复杂动画代码由人核实后另改，随后复渲。若触及剪辑室，另存新版本，回片后重新检查。
- 初版保留在输出根目录，修订版在 `revision/`。`dual_review_diff.md` 和 `revision/edits.json` 记录实际修改。修订后的机检通过不代表模型或人已复审。最后以同版视频、SRT 和报告交付。
- `dual_review.py` 仅兼容旧版独立分镜的审查。默认只读，`--dry-run` 不发请求。显式选 `--mode fix` 时只在隔离副本中改有限字段，写出 `*.revised.json`。已有 `plan.json` 的工程走统一入口，避免两份时间表分别被改。
