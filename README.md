# Pi Browser Tabs

让 **Pi Coding Agent**（`@earendil-works/pi-coding-agent`）支持在输入框中使用 `$` 快速 `@` 引用当前 Chrome 浏览器中的标签页，通过 **Chrome MV3 扩展 + 本地 Scoped CDP Relay** 安全桥接日常浏览器，并由 **`agent-browser`** 执行精准自动化操控。

## 核心特性

### 原生 `$` 标签页引用与智能补全
- **中英文无空格触发**：在 Pi 输入框输入 `$`（如 `$git`、`$3000`、`检查$142`）即可唤起原生补全菜单，自动插入规范化标签 `$tab:<id>(<host>)`。
- **MRU 智能排序与多维筛选**：优先按「最近使用（MRU）> 已挂载（`●`）> 当前激活（`★`）> 窗口顺序」排列；支持按标题、域名、URL 模糊匹配，以及纯数字 Tab ID 前缀匹配与 `$tab:` 前缀输入。
- **快捷别名与多 Tab 协同**：支持 `$tab:active` 快速引用当前激活标签页；单条消息可同时引用多个标签页（自动去重），并按需自动挂载注入上下文。
- **防误触机制**：自动跳过全大写环境变量（`$HOME`、`$PATH`、`${FOO}`）、已完成补全的 `$tab:<id>(...)`、转义写法 `\$tab:...` 以及无匹配项（如价格 `$100`）。

### 单 Tab 作用域隔离与多层安全防护
- **短期能力 Token（Capability Token）**：为每个 Tab 签发独立 `cap_` 短期 Token（30 分钟滑动续期——握手与每次已授权命令都会续期，断开挂载或关闭 Tab 时立即吊销），作用域严格限定在单个 Tab 内；主 Relay Token 永不进入模型上下文与 Shell 历史，且 URL 采用无转义 `base64url` 编码。若 Relay 响应未返回 `cap_` 能力 Token（例如版本错配），该 Tab 引用直接标记为 `[UNAVAILABLE]` 并给出 `[UNAUTHORIZED]` 原因，绝不回退到主 Relay Token。吊销不只作用于新连接：已建立的 CDP 连接会立即失权并以 `4403` 关闭（见下文「授权撤销与错误码」）。
- **本地监听与 CSWSH 防御**：Relay 仅绑定 `127.0.0.1`（`localhost` 自动归一化为 `127.0.0.1`），Token 校验使用恒定时间比较（`timingSafeEqual`），严格拦截跨站网页 `Origin` 请求，配置文件以 `0600` 权限原子写入。配置或 `--host` 指向任何非回环地址时直接以配置错误拒绝启动，不会绑定到可路由网卡。
- **绝不误关日常浏览器**：CDP Router 主动拦截 `Browser.close`，仅断开当前 CDP WebSocket 会话，保障用户真实 Chrome 窗口安全。
- **双授权模式与敏感页屏蔽**：
  - 支持 **按需自动 Attach（`on-demand`）** 与 **仅手动白名单（`manual-allowlist`）** 两种模式，可在扩展 Popup 或网页右键菜单一键授权/撤销。
  - 授权只来自用户操作：`manual-allowlist` 下 Relay 新建的 Tab **不再自动加白**（返回的 `allowed` 为 `false`），必须在 Popup 或网页右键菜单显式允许后才能挂载，否则返回 `[TAB_NOT_ALLOWED]`。
  - 自动屏蔽浏览器内部协议（`chrome://`、`chrome-extension://`、`devtools://`、`about:` 等）、Chrome Web Store 及自定义**域名黑名单**（自动覆盖子域名）。
- **作用域严格限定**：单 Tab 作用域的 CDP 客户端只能驱动该 Tab 及符合规则的弹窗，不能用 `Target.createTarget` 新建 Tab（返回 `[TAB_NOT_ALLOWED]`，新建 Tab 需要全局作用域 `/cdp/<token>/all`）；命中黑名单的弹窗不会进入作用域，其标题与 URL 不会出现在 `Target.getTargets` / `Target.targetCreated` 中。
- **空闲自动回收与紧急断开**：支持配置空闲自动释放时间（默认 10 分钟，仅在无活跃 CDP 连接时自动 Detach），也可随时一键释放单个或全部调试挂载。被回收或解挂的 Tab **不会静默自愈**：后续命令直接返回 `[DEBUGGER_DETACHED]`，必须重新挂载取得新的能力 Token。

### 授权撤销与错误码

授权状态以 Relay 的单一事实源（`ExtHub`）为准：**每条 CDP 命令在转发前都会重新校验**，而不是只在握手时校验一次。授权判定本身是一个共享纯函数（`evaluateTabAuthorization`），Relay 与 Chrome 扩展复用同一份规则：黑名单优先于手动白名单，`on-demand` 忽略白名单。

- **撤销时机**：`POST /api/tabs/<id>/detach`、`chrome.debugger` 被动断开（`debugger.detached`）、Tab 关闭（`tab.removed`）、扩展断连、能力 Token 过期（空闲回收器按 TTL 清理）。
- **导航与策略变更即撤销**：授权在挂载后继续被追踪。已挂载的 Tab **导航进入黑名单域名**，或**策略收紧**（切换到 `manual-allowlist`、扩大黑名单）后，该 Tab 的调试授权立即撤销：能力 Token 失效、挂载状态清零、Relay 尽力让 Chrome 断开调试会话，并照常按下面的规则关闭受影响的连接。要恢复操作，必须由用户重新授权（必要时在 Popup 里显式允许）并重新挂载取得新的能力 Token。
- **扩展侧兜底复查**：Chrome 扩展在转发每条 `debugger.sendCommand` 前会用同一个函数重新读取 `chrome.tabs.get` 并判定授权；不通过时先断开挂载再返回 `[TAB_RESTRICTED]` / `[TAB_NOT_ALLOWED]` / `[TAB_NOT_FOUND]`，因此即使 Relay 漏掉了某次撤销，命令也不会抵达页面。
- **对已建立连接的影响**：立即清理该 Tab 的 CDP 会话并推送 `Target.detachedFromTarget`；主 Tab 的 WebSocket 以关闭码 **`4403`** 关闭（reason 形如 `Authorization revoked: <reason>`）。被撤销的是弹窗时只把该弹窗移出作用域，主 Tab 的连接继续可用。
- **关闭码 / 错误码**：

| 场景 | 关闭码 / 错误码 | 行为 |
|---|---|---|
| 能力 Token 过期或与当前授权不匹配 | `4403` + `[UNAUTHORIZED]` | 先回 `[UNAUTHORIZED]`，随后关闭连接；重新挂载才能取得新 Token |
| 解挂 / 被动断开 / Tab 关闭 / 扩展断连 / 授权过期回收 | `4403`（reason 为 `DEBUGGER_DETACHED`、`TAB_NOT_FOUND`、`EXTENSION_DISCONNECTED`、`CAP_EXPIRED`） | 连接随授权一起失效，不再转发任何命令或事件 |
| 命令发往未挂载的 Tab | `[DEBUGGER_DETACHED]` | 不隐式重新挂载，需重新 `attach` 取得新授权 |
| 页面命中黑名单 / 手动白名单未授权 | `[TAB_RESTRICTED]` / `[TAB_NOT_ALLOWED]` | 命令在转发前被拒绝（Relay 与扩展各查一次） |
| 已挂载后导航进黑名单 / 策略收紧 | `4403`（reason 为 `TAB_RESTRICTED` 或 `TAB_NOT_ALLOWED`） | 立即撤销授权并尽力解挂；重新挂载才能继续操作 |
| 单 Tab 作用域内调用 `Target.createTarget` | `[TAB_NOT_ALLOWED]` | 新建 Tab 需要全局作用域 `/cdp/<token>/all`，单 Tab 授权不能自我扩权 |

- **重新授权路径**：`POST /api/tabs/<id>/attach` 会重新挂载并签发新的 `cap_` 能力 Token，客户端应改用新 URL 重连，而不是复用旧连接或旧 Token。

### 完整 CDP 路由与 `agent-browser` 深度协同
- **复用日常登录态**：直接操作你已打开并登录的真实标签页，无需重新认证或启动独立无头浏览器。
- **弹窗与子帧透明支持**：自动将当前作用域 Tab 打开的 `target="_blank"` / OAuth 弹窗（基于 `openerTabId`）纳入同一 CDP 作用域，并支持 OOPIF iframe / Worker 子会话路由。弹窗的发现与挂载只有一条路径：无论 `openerTabId` 在创建事件还是后续更新事件中出现，都按同一策略入域并按 `autoAttach` 自动挂载；同一目标只宣告一次 `Target.targetCreated`，之后的变化走 `Target.targetInfoChanged`。
- **真实版本透传**：Chrome 扩展连接时上报真实 Chrome 版本号与 `User-Agent`，消除 `agent-browser` 过时版本告警。
- **上下文引导与生命周期兜底**：
  - 自动检测 `agent-browser` 安装状态，向模型注入每 Tab 独立命令前缀、无障碍快照（`snapshot -i`）与截图读图建议。
  - 监听 `bash`/`powershell` 工具调用，若模型动态引用其他 Tab（`/cdp/.../tab/<id>`），在按需模式下自动补齐挂载。
  - Tab 关闭或 Pi 会话退出时只关闭**本 Pi 会话**对应的 `agent-browser` session（`pi-tab-<sessionKey>-<tabId>`，`sessionKey` 每个 Pi 会话随机生成）：多个 Pi 会话共用同一 Tab 时各自清理、互不影响，防止孤儿进程残留。

### 高可靠桥接与低干扰终端体验
- **默认关闭、按需启用**：Pi 启动时默认不开启浏览器桥接（不拉起 Relay、不显示状态指示、不触发 `$` 补全与上下文注入），在当前会话输入 `/browser`（或 `/browser on`）后才开启，随时可通过 `/browser off` 关闭。快速反复关闭再开启时，只有最新一轮启用流程能更新状态与连接。
- **MV3 保活与秒级恢复**：结合 `chrome.alarms` 保活、标签页事件驱动重连、指数退避与 `chrome.storage.session` 状态恢复，重连后自动与 `chrome.debugger.getTargets()` 对账；工具栏徽章实时展示 `CFG` / `OFF` / `ON` / 已挂载数。
- **共享守护进程与热升级**：多 Pi 实例共享同一个本地 Relay，开启时自动拉起；检测到协议版本变更时通过 `POST /api/shutdown` 自动热重启替换旧 Relay。
- **一键剪贴板配对**：`/browser token` 与 `/browser rotate-token` 跨平台自动复制 Token 到剪贴板，Popup 支持「粘贴并连接」一键提取 Token 与端口完成配对。
- **零占行 `pi-open-tui` 状态指示**：开启后默认嵌入输入框下边框左侧（不额外占用终端行，自动适配窄屏紧凑模式，非 `pi-open-tui` 环境自动降级为状态栏），可通过 `/browser ui` 自由切换 5 种位置并持久化。

## 架构概览

- `packages/protocol`：共享协议类型、`$tab:<id>(<host>)` 解析/格式化与受限 URL 校验。
- `packages/relay-server`：本地共享 CDP Relay 守护进程（监听 `127.0.0.1`，默认端口 `19222`），负责单 Tab 作用域 CDP 路由（`ws://127.0.0.1:<port>/cdp/<capToken>/tab/<tabId>`）、`/json/*` 发现端点、CSWSH 鉴权、能力 Token 签发、空闲回收与热重启。
- `packages/chrome-extension`：Chrome Manifest V3 扩展，负责标签页实时同步、`chrome.debugger` 按需挂载与命令转发、Popup 配置面板与网页右键菜单管理。
- `packages/relay-client`：宿主无关的 Relay 生命周期客户端（探活、自动拉起、协议版本热重启、标签页刷新、能力 Token 挂载）。Pi 扩展与 MCP 入口共用这一份，避免两套"谁是真相"的分歧。
- `packages/mcp`：宿主无关的 MCP（stdio）入口 `@browser-bridge/mcp`，只做**发现、读取与交接**：列标签页、把某个 Tab 解析成单 Tab 作用域的 CDP 端点、读正文、截图。操控仍交给 `agent-browser`。
- `packages/pi-extension`：Pi Coding Agent 扩展（第一优先级宿主），负责 `$` 原生自动补全、`before_agent_start` 上下文注入、`tool_call` 自动挂载兜底、`/browser` 管理命令与 `pi-open-tui` 内联状态渲染。

## 快速开始

### 1. 安装依赖并构建

```bash
pnpm install
pnpm build
pnpm test
```

### 2. 安装 `agent-browser` CLI

```bash
npm i -g agent-browser
agent-browser --version
```

### 3. 加载 Chrome 扩展

1. 在 Chrome 地址栏打开 `chrome://extensions`
2. 开启右上角 **开发者模式（Developer mode）**
3. 点击 **加载已解压的扩展程序（Load unpacked）**
4. 选择目录：`packages/chrome-extension/dist`

### 4. 在 Pi 中安装扩展

方式 A（推荐，Git 方式安装并支持 `pi update`）：

```bash
pi install git:github.com/akirousnow/pi-browser-tabs
```

安装后，Chrome 扩展解压目录也位于 `~/.pi/agent/git/github.com/akirousnow/pi-browser-tabs/packages/chrome-extension/dist`，可直接加载到 Chrome。

方式 B（本地源码临时调试）：

```bash
pi -e ./packages/pi-extension
```

### 5. 完成首次配对（仅需一次）

1. 在 Pi 中运行 `/browser token`，显示的 **Relay Token** 会自动复制到剪贴板（默认端口 `19222`，配置文件位于 `~/.pi/browser-relay/config.json`）。
2. 点击 Chrome 工具栏中的 **Pi Browser Tabs Bridge** 图标，点击 **粘贴并连接**（或手动填入 Token 后点击 **保存并连接**）。
3. 图标变为绿色 `ON` 且 Pi 状态指示显示 `● Chrome N` 即配对成功。

### 6. 在其他宿主中使用（可选，MCP）

Pi 扩展是最完整的入口；其余支持 MCP 的宿主（Claude Code、Cursor、Codex、Windsurf、Zed 等）可以接入同一个本地 Relay 与同一个 Chrome 扩展。

```bash
pnpm build   # 产出单文件 packages/mcp/dist/index.mjs（含内置 relay CLI）
```

在宿主的 MCP 配置里指向这个文件即可（stdio，无需联网）：

```json
{
  "mcpServers": {
    "my-browser": {
      "command": "node",
      "args": ["/绝对路径/pi-browser-tabs/packages/mcp/dist/index.mjs"]
    }
  }
}
```

可用工具：

| 工具 | 用途 |
|---|---|
| `my_browser_relay_status` | Relay 是否运行、协议版本、扩展是否连接、可见标签页数 |
| `my_browser_list_tabs` | 列出标签页（标题 / URL / 域名 / 是否已挂载 / 是否受限），支持过滤与上限 |
| `my_browser_resolve_tab` | 授权单个 Tab，返回 `cap_` 能力 Token、作用域 CDP 地址与可直接执行的 `agent-browser` 前缀 |
| `my_browser_read_tab_text` | 通过作用域 CDP 读页面正文（或指定选择器），可选 Markdown 与截断 |
| `my_browser_screenshot` | 截图（默认 PNG；超过内联预算自动改抓 JPEG q70） |

几条与 Pi 一致的硬约束：

- 所有读取都要先 `attach`，拿到的是**单 Tab 能力 Token**；`manual-allowlist` 模式下不会自动加白，未授权会返回 `TAB_NOT_ALLOWED` / `TAB_RESTRICTED`，需要用户在扩展 Popup 里显式允许。
- MCP 进程**绝不**调用 `/api/shutdown`：Relay 是共享守护进程，宿主退出只丢弃自己的客户端，停服只能来自 `/browser restart` 或协议热升级。
- MCP 只做发现 / 读取 / 交接，**操控走 `agent-browser`**（把 `agentBrowserPrefix` 直接拼上子命令即可）。
- 真 Chrome 的验收脚本：`node scripts/smoke.mjs`（手动跑，不进 CI）。

## 日常使用

- Pi 会话默认**不自动开启**本功能；需要使用时先输入 `/browser` 开启（关闭则输入 `/browser off`）。
- 开启后，在 Pi 输入框键入 `$`（如 `$git`、`$3000`、`$142` 或 `$active`），从下拉列表中选择目标 Chrome Tab，自动插入如 `$tab:142(localhost:3000)`。
- 直接发消息即可，支持同一条消息引用多个 Tab，例如：
  `帮我检查 $tab:142(localhost:3000) 页面上的报错，并对照 $tab:156(github.com) 的说明修复`
- 常用管理命令：
  - `/browser` / `/browser on`：开启当前会话的浏览器标签页桥接与 `$` 补全（已开启时显示当前状态）
  - `/browser off`：关闭当前会话的浏览器桥接与状态指示
  - `/browser status`：查看开启状态、Relay、Chrome 扩展与 `agent-browser` 状态
  - `/browser tabs`：交互式选择标签页插入到输入框（未开启时自动开启）
  - `/browser ui [bottom-left|bottom-right|top-left|top-right|hidden]`：切换状态指示在 `pi-open-tui` 输入框边框中的位置或彻底隐藏（默认嵌入下边框左侧，不额外占行）
  - `/browser token`：查看配对端口与 Token（自动复制到剪贴板，未开启时自动开启）
  - `/browser attach <tabId>` / `/browser detach [tabId|all]`：手动挂载或释放调试条
  - `/browser rotate-token`：轮换新 Token 并自动热重启 Relay
  - `/browser restart`：手动重启并重新连接本地 Relay
