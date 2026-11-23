# Pi Browser Tabs

让 **Pi Coding Agent**（`@earendil-works/pi-coding-agent`）支持在输入框中使用 `$` 快速 `@` 引用当前 Chrome 浏览器中的标签页，通过 **Chrome MV3 扩展 + 本地 Scoped CDP Relay** 安全桥接日常浏览器，并由 **`agent-browser`** 执行精准自动化操控。

## 架构概览

- `packages/protocol`：共享协议类型、`$tab:<id>(<host>)` 解析/格式化与受限 URL 校验。
- `packages/relay-server`：本地共享 CDP Relay 守护进程（仅监听 `127.0.0.1`，默认端口 `19222`）：
  - 提供单 Tab 隔离作用域 CDP 端点：`ws://127.0.0.1:<port>/cdp/<capToken>/tab/<tabId>`（按 Tab 签发 30 分钟滑动有效期短期能力 Token，主 Token 永不进入模型上下文与 Shell 历史）
  - 自动将页面内 `target="_blank"` / OAuth 弹窗（`openerTabId`）纳入当前作用域，并支持 OOPIF iframe / Worker 子会话映射
  - **拦截 `Browser.close`**：只断开当前会话，绝不误关用户真实 Chrome 浏览器
  - 支持 `POST /api/shutdown` 真热重启与扩展升级后自动替换旧 Relay；校验 WebSocket `Origin` 与 Token 防御 CSWSH
- `packages/chrome-extension`：Chrome Manifest V3 扩展：
  - 实时同步标签页列表与真实 Chrome 版本号给本地 Relay（消除 `agent-browser` 过时版本告警）
  - 通过 `chrome.debugger` 按需挂载指定 Tab，内置 MV3 Service Worker 保活、标签页事件驱动秒级重连与 `chrome.storage.session` 状态恢复
  - Popup 支持「粘贴并连接」、切换「按需自动 Attach / 仅手动白名单」、域名黑名单与紧急 Detach；网页右键菜单支持一键允许/断开当前页
- `packages/pi-extension`：Pi Coding Agent 扩展：
  - 注册 `$` 原生自动补全触发器（支持 MRU 最近使用置顶、标题/域名/Tab ID 模糊筛选、`$tab:active` 快捷别名、不误触 `$HOME`/`$PATH`）
  - 通过 `before_agent_start` 解析单/多个 `$tab:<id>(<host>)`，按需挂载并向模型注入短期 `cap_` Token 的 `agent-browser` 命令前缀与截图读图引导；Tab 关闭或退出会话时自动清理孤儿 `agent-browser` session
  - 提供 `/browser` 命令（`/browser token` 自动复制剪贴板、`/browser ui` 切换边框状态位置）与 `pi-open-tui` 内联边框状态指示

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

1. 在 Pi 中运行 `/browser token`，复制显示的 **端口**（默认 `19222`）与 **Relay Token**（配置文件位于 `~/.pi/browser-relay/config.json`）。
2. 点击 Chrome 工具栏中的 **Pi Browser Tabs Bridge** 图标，粘贴 Token，点击 **保存并连接**。
3. 图标变为绿色 `ON` 且 Pi 底部状态栏显示 `Browser: Chrome (N tabs)` 即配对成功。

## 日常使用

- 在 Pi 输入框键入 `$`（如 `$git`、`$3000`、`$142` 或 `$active`），从下拉列表中选择目标 Chrome Tab，自动插入如 `$tab:142(localhost:3000)`。
- 直接发消息即可，支持同一条消息引用多个 Tab，例如：
  `帮我检查 $tab:142(localhost:3000) 页面上的报错，并对照 $tab:156(github.com) 的说明修复`
- 常用管理命令：
  - `/browser status`：查看 Relay、Chrome 扩展与 `agent-browser` 状态
  - `/browser tabs`：交互式选择标签页插入到输入框
  - `/browser ui [bottom-left|bottom-right|top-left|top-right|hidden]`：切换状态指示在 `pi-open-tui` 输入框边框中的位置或彻底隐藏（默认嵌入下边框左侧，不额外占行）
  - `/browser token`：查看配对端口与 Token
  - `/browser attach <tabId>` / `/browser detach [tabId|all]`：手动挂载或释放调试条
  - `/browser rotate-token`：轮换新 Token
