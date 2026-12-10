# Personal Working Console (个人工作台)

一个专为**桌面端 + 移动端 PWA** 与 **各类 AI Agent（MCP / REST）协同**打造的个人工作台，基于 Next.js + SQLite + Framer Motion 构建，可直接部署在家庭 NAS Docker 中并通过公网访问。

---

## 核心特性

- **今日工作台 (`Today`)**：今日完成度进度环、今日聚焦清单、灵感快览与协同动态。
- **灵感收件箱 (`Idea Inbox`)**：随时记录闪念与 AI Agent 推送的想法，支持标签过滤、置顶与一键转化为 Todo。
- **任务与进度 (`Tasks & Progress`)**：**清单 ↔ 看板** 顺滑切换，支持子任务拆解、`0–100%` 进度条与 Worklog 工作日志。
- **项目管理 (`Projects`) & 协同动态 (`Activity`)**：追踪长期项目推进，统一查看自己与 AI Agent 的每一步记录。
- **双语原生支持**：支持**中文 / English** 一键切换与暗黑/明亮主题切换。
- **双层安全设计（适配公网 NAS）**：
  - **用户端**：密码锁 + HMAC 签名 HttpOnly Session Cookie + 防爆破锁定。
  - **AI Agent 端**：256-bit Bearer Token、读写作用域隔离（`read` / `write`）、过期时间、可选 IP 白名单、滑动窗口限流及完整请求审计日志。

---

## 快速本地运行

```bash
npm install
npm run dev
```

访问 `http://localhost:3000`。

---

## NAS Docker 部署指南

1. 将项目拷贝到 NAS 目录后，编辑环境变量或直接启动：

```bash
# 可选：设置公网访问密码与签名密钥
export CONSOLE_PASSWORD="你的强密码"
export AUTH_SECRET="$(openssl rand -hex 32)"

docker compose up -d --build
```

2. 数据持久化在宿主机 `./data/console.db`。
3. 建议配合 NAS 反向代理（Nginx / Lucky / Synology Reverse Proxy / Cloudflare Tunnel）开启 **HTTPS** 公网访问。
4. 手机端用 Safari / Chrome 打开后，选择「添加到主屏幕」即可获得接近原生 App 的 PWA 体验。

---

## 通用 AI Agent (MCP / REST) 接入指南

1. 登录工作台，进入左侧 **「Agent 与安全」** 页面，可为不同的 AI Agent（如 Claude、Cursor、自动化脚本等）分别创建独立的 Token（支持生成多个，各自隔离 `Read + Write` / `Read Only` 权限、过期时间与 IP 白名单）。
2. 在你的 MCP 客户端配置中加入 **Streamable HTTP MCP**（或直接复制页面上的配置片段）：

```json
{
  "mcpServers": {
    "personal-console": {
      "url": "https://你的NAS公网域名/api/mcp",
      "headers": {
        "Authorization": "Bearer pwc_你的Token"
      }
    }
  }
}
```

或使用仓库内置的零依赖本地 Stdio 桥接脚本：

```json
{
  "mcpServers": {
    "personal-console": {
      "command": "node",
      "args": ["/你的路径/personal-working-console/mcp/server.mjs"],
      "env": {
        "CONSOLE_URL": "https://你的NAS公网域名",
        "CONSOLE_TOKEN": "pwc_你的Token"
      }
    }
  }
}
```

### 标准 OAuth 2.1 与内置 MCP 工具列表（19 个）
- 支持标准 MCP OAuth 2.1（`/.well-known/oauth-protected-resource`、`/.well-known/oauth-authorization-server`、DCR `/api/oauth/register` 与 PKCE `S256` 授权码流程），可直接用于 Gemini 等支持 OAuth 的远程 MCP 客户端，同时兼容 Bearer API Token。
- **上下文与日程**：`get_console_context` / `get_schedule`
- **灵感管理**：`add_idea` / `list_ideas` / `update_idea` / `delete_idea` / `promote_idea_to_todo`
- **任务、子任务与日志**：`add_todo` / `list_todos` / `get_todo` / `update_todo`（支持 `subtasks` 子任务、`tags`、`projectId` 等完整字段）/ `reorder_todos` / `delete_todo` / `log_task_progress` / `delete_task_log`
- **项目管理**：`list_projects` / `create_project` / `update_project` / `delete_project`
