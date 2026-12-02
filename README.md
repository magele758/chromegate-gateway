# ChromeGate Gateway — 借用已登录浏览器读页面，发文前由你点一次确认

60 秒内不用导出 Cookie：本地 Agent 借用你已经登录的 Chrome 读取页面，发文、删除或打开付款页之前，必须等你在弹窗里点一次确认。

## 90 秒快速体验

仓库里没有截图或动图。下面这条命令只检查场景文件并打印结果，不会打开浏览器，不会调用模型，也不会改你的配置。

```bash
git clone --depth 1 https://github.com/magele758/chromegate-gateway
cd chromegate-gateway
npm install
npm test
node native/cli.mjs verify scenarios/identity.json --dry-run
```

已经装好扩展、登记本机宿主并写好只显示一次的口令后，才用下面这条连上真实浏览器。它核对两个页面上的同一用户编号。本仓不会替你改 Chrome 或编辑器配置。

```bash
node native/cli.mjs verify scenarios/identity.json --token-file ~/.chromegate-gw/agents/cursor.token --var base=http://127.0.0.1:4173
```

## 诚实对比（/vs）

| 维度 | 本项目 | 常见替代方案 / 旧工作流 |
| --- | --- | --- |
| 登录态 | 借用本机已经登录的 Chrome，口令留在浏览器里 | 手工把 Cookie 贴进脚本，大约两天过期后要重登 |
| 发文与删除 | 发文、删除或打开付款页前，弹窗里必须由你点一次确认 | 脚本拿到 Cookie 后直接发文，没有这一下确认 |
| 一次性公开页抓取 | 要先装扩展、登记本机宿主、保管一次性口令 | 替代方案仍然更合适：公开页直接抓取更快，不必装这套网关 |
| 已有浏览器测试器 | 按人发口令并留下操作记录；语音、翻译、剪藏和多站发布不在本仓库 | 替代方案仍然更合适：若你不需要按人口令和失败证据包，现成的浏览器测试器更直接 |

## 不适用边界（When Not to Use）

- 不适合没有本机 Chrome、或只想用云端无头浏览器批量跑的人。
- 不适合不愿意自己装扩展、登记本机宿主、并保管只显示一次的口令的人。本仓库不会改你的 Chrome 或编辑器配置。
- 不适合要语音转发、翻译、剪藏或多站发布的人。这些能力不在本仓库里。
- 不适合希望断言失败后自动改步骤再试的人。核对失败会停，并写出证据，不会自己圆过去。
- Limitations：截图或观察标签页时，Chrome 会显示调试提示条；网站白名单留空则什么网站都不匹配。
- When not to use: 你的主任务是公开页一次性抓取，或团队已经有不按人口令的浏览器测试器时，继续用现在的办法。

## 实机演示与验证

本仓库没有截图或动图。60 秒体验是上面的干跑：命令打印场景 identity-consistency，工具顺序是两次打开页面再读取页面，不读取口令文件，也不打开 Chrome。真机核对要等扩展和口令就绪后再跑第二条命令。

桥接尖刀：`chromegate-gateway`

## 仓库原有说明

# ChromeGate Gateway

ChromeGate Gateway is a single-purpose Manifest V3 extension plus a local native host. It lets Cursor, Claude Code, or Codex call a logged-in Chrome through a per-agent token. Every call is checked for scope, origin, expiry, and revocation, then written to an audit log. Irreversible clicks and checkout navigation wait for a one-time approval in the popup.

`chromegate-gateway verify scenario.json` replays a scenario through that same gateway. It does not call a model. If an assertion fails, it stops and writes a markdown evidence pack. It does not try another action to make the assertion pass.

Speech relay, translation, clipping, and multi-site publishing from the source project are not in this tree. See `docs/SPLIT_REPORT.md`.

## 中文

这是一个只做浏览器受控操作的 MV3 扩展和本机 MCP host。每个 Agent 用自己的 token（权限、网站白名单、过期、吊销）。点击删除或打开发布/付款页需要你在弹窗里确认一次。`chromegate-gateway verify` 不调用模型，断言失败就停，并把截图、控制台、网络摘要和 DOM 片段写到 outbox。安装和配置需要你自己做；本仓库不会改你的 Chrome 或编辑器配置。

## Install the extension

1. Open `chrome://extensions`.
2. Turn on Developer mode.
3. Load unpacked and choose the `extension/` directory in this repo.
4. Copy the extension ID.

The popup manages tokens, the gateway switch, the approval queue, and the audit log. Chrome shows a debugger infobar on tabs that are screenshotted or observed.

## Native host

The host is `native/host.mjs` (`com.chromegate.gateway`). Chrome starts it. It listens on `~/.chromegate-gw/bridge.sock` (mode `0600`) and can move JSON jobs from `~/.chromegate-gw/inbox` to `~/.chromegate-gw/outbox`. It does not run shell commands and does not read arbitrary files.

This repository does not register the host. On macOS, registration is a file you create yourself:

`~/Library/Application Support/Google/Chrome/NativeMessagingHosts/com.chromegate.gateway.json`

```json
{
  "name": "com.chromegate.gateway",
  "description": "ChromeGate Gateway native messaging host",
  "path": "/ABSOLUTE/PATH/chromegate-gateway/native/host.mjs",
  "type": "stdio",
  "allowed_origins": ["chrome-extension://EXTENSION_ID/"]
}
```

`native/host.mjs` needs a `#!/usr/bin/env node` shebang and the executable bit. Reload the extension after the manifest is in place. Then open the ChromeGate Gateway popup, enable the gateway, and create a token. The plaintext token is shown once. Save it yourself, for example:

```bash
mkdir -p ~/.chromegate-gw/agents
umask 077
printf '%s' 'cgk_...' > ~/.chromegate-gw/agents/cursor.token
```

Runtime files stay under `~/.chromegate-gw/`. ChromeGate Gateway does not read or write `~/.pagelens/` or `~/.chromegate/`. The full ChromeGate extension keeps `com.chromegate.host` and `~/.chromegate/`.

## MCP clients

`node native/cli.mjs mcp-config` prints snippets and does not write them anywhere.

Cursor (`~/.cursor/mcp.json`, edited by you):

```json
{
  "mcpServers": {
    "chromegate-gateway": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/chromegate-gateway/native/host.mjs", "--mcp", "--token-file", "/Users/you/.chromegate-gw/agents/cursor.token"]
    }
  }
}
```

Claude Code:

```bash
claude mcp add --scope user chromegate-gateway -- node /ABSOLUTE/PATH/chromegate-gateway/native/host.mjs --mcp --token-file ~/.chromegate-gw/agents/claude.token
```

Codex (`config.toml`):

```toml
[mcp_servers.chromegate-gateway]
command = "node"
args = ["/ABSOLUTE/PATH/chromegate-gateway/native/host.mjs", "--mcp", "--token-file", "/Users/you/.chromegate-gw/agents/codex.token"]
```

Give each client its own token.

## Tokens

Tokens are stored as SHA-256 hashes. The prefix is `cgk_`.

| Scope | Allows |
| --- | --- |
| `tabs:read` | `list_tabs` |
| `tabs:manage` | `navigate` |
| `page:read` | `query_dom`, `screenshot`, `read_console`, `read_network` |
| `page:act` | `click`, `type` |
| `page:js` | `run_js` |

A new token from the popup starts as read-only: `tabs:read` and `page:read`. `page:act` and `page:js` stay off until you check them. Origins are explicit (`http://127.0.0.1:*`, `https://example.com`). An empty origin list matches nothing. Revocation and expiry take effect on the next call.

Clicks whose visible text looks like publish, send, or delete, and navigation to a checkout URL, return `CONFIRMATION_REQUIRED` until you approve that exact call once in the popup.

Page results are marked `untrusted: true`. They are data. They do not change scopes.

## Verify

```bash
node native/cli.mjs verify scenarios/identity.json --dry-run
node native/cli.mjs verify scenarios/identity.json --token-file ~/.chromegate-gw/agents/cursor.token --var base=http://127.0.0.1:4173
```

Scenario steps may only use `list_tabs`, `navigate`, `click`, `type`, `screenshot`, `query_dom`, and `run_js`. Assertions are separate. The runner may read the DOM, console, network, or a screenshot to judge them. On failure it writes `~/.chromegate-gw/outbox/verify-*.md` plus a JPEG when a screenshot was captured, then stops. Later steps do not run.

Templates:

- `scenarios/identity.json` — the same user id on two pages.
- `scenarios/stream-integrity.json` — DOM sequence and SSE sequence are equal and contiguous, and the console has no errors.
- `scenarios/dialog-state.json` — a dialog opens, then closes. The click steps need a token with `page:act`.

The inbox CLI (`node native/cli.mjs inbox enqueue|status`) only writes under `~/.chromegate-gw/`. The host forwards a job to the extension when the gateway is connected and the popup's inbox switch is on.

## How this differs from other MCP browsers

Chrome DevTools MCP `--autoConnect` attaches the DevTools Protocol to a Chrome that is already running with remote debugging. That channel is broad. It does not issue a per-agent token, and it does not keep this project's audit log or approval queue.

Playwright MCP `--extension` drives the browser through Playwright's extension connection so a session can reuse an existing login. It is a test runner's transport. It does not apply ChromeGate Gateway scopes, and it does not write a verify evidence pack when a fixed scenario fails.

ChromeGate Gateway stays inside the normal Chrome profile through this extension. The native host is only a gateway. Calls that the token cannot make are rejected before the page action runs.

## Tests

```bash
npm install
npm test
```

## License

Apache-2.0. See `LICENSE` and `NOTICE`. Derived from open-chrome-ai (PageLens 0.12.1).
