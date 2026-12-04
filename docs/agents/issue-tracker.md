# Issue 跟踪

Issue 和规格存放在 `.scratch/<主题>/` 中。

- 规格写入 `.scratch/<主题>/spec.md`。
- 每张工单各用一个 `.scratch/<主题>/issues/<NN>-<名称>.md` 文件，从 `01` 编号。
- 工单顶部的 `Status:` 使用 `triage-labels.md` 中的标签字符串。
- 以 `Blocked by:` 记录阻塞工单。评论追加到 `## Comments`。
- 发布时创建对应工单文件，读取时使用工单路径。
