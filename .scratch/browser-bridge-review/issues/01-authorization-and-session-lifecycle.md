# 01 · 修复浏览器桥接的授权边界与会话生命周期

Status: resolved

Blocked by: 无

## 背景

Pi Browser Tabs 通过本地 Relay 操作用户正在使用的 Chrome。本工单跟踪 `93ed923` 的全仓审查发现，验收以 README 的授权与会话约定为准。 [README.md](../../../README.md#L13)

## 授权边界

- [x] Relay 只在 `127.0.0.1` 监听，其他监听地址返回配置错误。当前监听器直接使用配置中的地址。 [监听配置](../../../packages/relay-server/src/server.ts#L409)
- [x] 只有取得 Tab 能力 Token 的挂载才生成模型可见的 CDP 命令。响应缺少能力 Token 时，将该引用标为不可用。现有回退会把主 Relay Token 带进命令前缀。 [上下文注入](../../../packages/pi-extension/src/context-injector.ts#L128)
- [x] Tab 解挂、关闭或能力 Token 到期时，相关 CDP 连接立即失去操作权限。重新挂载需要有效授权。当前凭据校验发生在握手，解挂处理后旧连接仍然打开。 [握手](../../../packages/relay-server/src/server.ts#L371) · [解挂](../../../packages/relay-server/src/cdp-router.ts#L617)
- [x] 限定 CDP 作用域为授权的 Tab 及符合规则的弹窗。手动白名单须由用户授权。当前客户端可将新建的独立 Tab 加入作用域，扩展还会自动加白。 [作用域](../../../packages/relay-server/src/cdp-router.ts#L451) · [新建 Tab 授权](../../../packages/chrome-extension/src/background.ts#L451)
- [x] Tab 导航或设置变更后，已有连接继续受黑名单和手动白名单约束。页面失去授权时停止转发命令和事件。当前命令转发依赖挂载时的授权判定。 [挂载检查](../../../packages/chrome-extension/src/background.ts#L334) · [命令转发](../../../packages/chrome-extension/src/background.ts#L417)

## 会话生命周期

- [x] 两个 Pi 会话使用同一 Tab 时，各自清理自己的 `agent-browser` 会话。任一退出或执行 `/browser off` 后，另一个仍可操作该 Tab。当前会话名只由 Tab ID 决定。 [命名](../../../packages/protocol/src/token-parser.ts#L207) · [清理](../../../packages/pi-extension/src/index.ts#L140)
- [x] 快速关闭再开启桥接时，只有当前启用流程可以更新状态。当前两个启停标志重新置位后，前一轮异步任务可能继续执行。 [Pi 侧启停](../../../packages/pi-extension/src/index.ts#L125) · [Relay 客户端启动](../../../packages/pi-extension/src/relay-client.ts#L229)
- [x] 弹窗在首次识别 opener 后走统一的发现和挂载逻辑。首次在更新事件中得到 opener 的弹窗也能按策略自动挂载。 [创建分支](../../../packages/relay-server/src/cdp-router.ts#L642) · [更新分支](../../../packages/relay-server/src/cdp-router.ts#L671)

## 维护性

- [x] 握手、设置更新和存储共用授权策略字段定义，让新策略字段有一处声明。 [握手](../../../packages/protocol/src/types.ts#L101) · [设置更新](../../../packages/protocol/src/types.ts#L143) · [存储](../../../packages/chrome-extension/src/storage.ts#L13)
- [x] 上下文格式化只接收渲染所需的数据。移除未使用的 Relay 配置参数。 [格式化签名](../../../packages/pi-extension/src/context-injector.ts#L147)

## 验证

- [x] 为授权撤销、导航和策略变更、并发 Pi 会话及快速启停补回归覆盖。通过 `pnpm build`、`pnpm typecheck` 和 `pnpm test`。审查时的基线为 23 个测试通过。

## Comments

- 实现完成于集成分支 `integration/browser-bridge-review` @ `bad2868`。
  - 批次 0 `8ee2563`：授权策略单一来源、仅回环监听、格式化签名瘦身、缺能力 Token 不回退主 Token
  - 批次 1 `81c89bc`：解挂 / 关闭 / 到期即时失权（`scope.grantToken`、`assertTabOperable`、`authorizationRevoked`、4403）
  - 批次 2 `f2cf0d9`：Tab 作用域收窄（禁止 createTarget、受限弹窗不入域）、扩展侧移除自动加白、弹窗发现与挂载统一
  - 批次 3 `e823849`：导航 / 策略收紧即时撤销（共享 `evaluateTabAuthorization` + 扩展转发前复查）
  - 批次 4 `befc9de` `3829c9f`：每个 Pi 会话独立 `agent-browser` 会话名、启停世代号
  - 审查修复 `bad2868`：授权单一来源、启停竞态、撤销时序、已跟踪 dist 产物重建
- 验证：`pnpm build` / `pnpm typecheck` / `pnpm test` 全绿，76 tests（protocol 22 / chrome-extension 8 / relay-server 27 / pi-extension 19）。
- 审查：Standards + Spec 两轴共 13 项发现，全部修复；dist 可重现，仅 icons 为非确定性产物不提交。
