# 术语表

跨包共用的领域术语。新增或改写术语前，先确认它与 `docs/adr/` 中的决策不冲突。

## Relay

监听 `127.0.0.1`（默认端口 `19222`）的本地共享守护进程，持有主 Relay Token，负责单 Tab 作用域的 CDP 路由、能力 Token 签发、鉴权与空闲回收。同一台机器上所有宿主共享同一个 Relay。

## 能力 Token（Capability Token）

形如 `cap_` 的短期凭证，作用域严格限定在**单个 Chrome Tab**。由 Relay 在 `attach` 时签发，30 分钟滑动续期，解挂 / 关闭 / 授权撤销时立即失效。主 Relay Token 永不进入模型上下文与 Shell 历史。

## 能力 Token 交接

把某个 Tab 的 `cap_` Token、作用域 CDP 地址（`ws://…/cdp/<capToken>/tab/<id>`）和可直接执行的 `agent-browser` 前缀交给调用方，由调用方自己去驱动该 Tab。MCP 的 `my_browser_resolve_tab` 就是一次交接：它只授予、不代劳。

## 宿主适配器

把中立层（`protocol` / `relay-server` / `chrome-extension` / `relay-client`）接到某个具体 Agent 上的薄层，例如 `packages/pi-extension`（Pi）与 `packages/mcp`（任意 MCP 宿主）。适配器可以有自己的交互（`$` 补全、内联状态、工具清单），但**不得**改写授权判定与 Token 语义。

## 挂载（Attach）

Chrome 扩展对某个 Tab 建立 `chrome.debugger` 会话的过程。挂载即代表该 Tab 获得调试授权；解挂、导航进黑名单、策略收紧、Tab 关闭都会让授权与能力 Token 一起失效。
