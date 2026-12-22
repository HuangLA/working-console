<div align="center">

<img src="public/icon-192.png" width="80" height="80" alt="Personal Working Console" />

# Personal Working Console

**桌面端 + 移动端 PWA · 年月日日程规划 · Todo 看板排期 · 通用 AI Agent（MCP / OAuth 2.1 / REST）原生工作台**

[![Next.js](https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-20232a?style=flat-square&logo=react)](https://react.dev/)
[![SQLite](https://img.shields.io/badge/SQLite-better--sqlite3-003B57?style=flat-square&logo=sqlite)](https://github.com/WiseLibs/better-sqlite3)
[![MCP Tools](https://img.shields.io/badge/MCP-19%20Tools-10b981?style=flat-square)](#ai-agent-接入指南mcp--oauth-21--rest)
[![OAuth 2.1](https://img.shields.io/badge/OAuth%202.1-PKCE%20%2B%20DCR-6366f1?style=flat-square)](#标准-oauth-21-远程连接)
[![PWA Ready](https://img.shields.io/badge/PWA-iOS%20%26%20Android-18181b?style=flat-square)](#agent-bridge--移动端-pwa)
[![Docker](https://img.shields.io/badge/Docker-Self--Hosted-2496ED?style=flat-square&logo=docker)](#nas--docker-自托管部署)
[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg?style=flat-square)](https://github.com/the-shop/mitnc/blob/main/LICENSE)

<p>
  <a href="#核心特性">核心特性</a> ·
  <a href="#界面预览">界面预览</a> ·
  <a href="#ai-agent-接入指南mcp--oauth-21--rest">AI Agent 接入</a> ·
  <a href="#nas--docker-自托管部署">Docker 部署</a> ·
  <a href="#技术栈与项目结构">项目结构</a>
</p>

<img src="docs/screenshots/today-light.png" alt="Personal Working Console — Today Workspace (Light)" width="100%" />

</div>

---

## 核心特性

### 1. 工作台与时间规划
- **今日工作台 (`Today`)**：聚合今日完成度进度环、高优待办与时间点、本周/本月日程快览、置顶灵感和最近协同动态。
- **年月日三尺度日程 (`Schedule`)**：支持**日视图时间轴**（含逾期顺延）、**月视图日历网格与月度目标**、以及**年视图热力图与年度里程碑**。
- **灵感收件箱 (`Idea Inbox`)**：低摩擦记录闪念与 AI Agent 自动推送的想法，支持标签筛选、置顶与一键转化为可执行 Todo。

### 2. 任务推进与协同追踪
- **清单 ↔ 5 列看板 (`Tasks & Progress`)**：
  - 清单视图支持多维度排序（手动排序、最新/最早创建、截止日期优先、优先级最高、最近更新）与**拖拽重排**。
  - 看板视图内置 5 个完整状态列（`待规划` / `待办` / `进行中` / `阻塞中` / `已完成`），支持**跨列拖拽切换状态**与同列排序。
- **子任务、防呆回退与 Worklog**：支持内嵌子任务拆解（`0–100%` 进度条自动联动）、已完成任务新增/取消勾选子任务自动回退 `进行中`、多行自动换行 Worklog 工作日志与幂等防连击去重。
- **项目管理 (`Projects`) & 协同动态 (`Activity`)**：按长期项目聚合任务推进率，并以时间线区分查看个人操作与各类 AI Agent 的协同记录。

### 3. 移动端与 iOS / Android PWA 原生体验
- **原生级 PWA 适配**：内置高清 PNG 图标集与 `manifest.webmanifest`，支持 iOS Safari / Android Chrome「添加到主屏幕」。
- **安全区与防误触手势**：针对全面屏 Home Indicator 底部安全区自适应布局；专为 iOS 独立 PWA 打造阻尼**下拉刷新**（自动避让看板横向滑动与任务拖拽手柄）。

### 4. 双层安全与公网 NAS 友好
- **Web 控制台防护**：口令登录锁 + HMAC-SHA256 签名 `HttpOnly` Session Cookie + 失败锁定防爆破。
- **Agent 接口隔离**：支持生成多个独立 `256-bit` Bearer Token，分别配置 `Read + Write` / `Read Only` 权限、有效期、可选 IP 白名单与滑动窗口限流，并记录完整请求审计日志。
- **双语与效率交互**：一键切换 **中文 / English** 与 **浅色 / 深色主题**，全局支持 `⌘K` 命令面板与 `C` 快速记录快捷键。

---

## 界面预览

### 浅色 & 深色工作台（今日聚焦）

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/today-light.png" alt="Today Workspace Light" />
      <br /><sub><b>今日工作台 · 浅色模式</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/today-dark.png" alt="Today Workspace Dark" />
      <br /><sub><b>今日工作台 · 深色模式</b></sub>
    </td>
  </tr>
</table>

### 日程规划 & 5 列看板协同

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/schedule-month.png" alt="Monthly Schedule & Timeline" />
      <br /><sub><b>日程规划 · 月视图与每日时间轴</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/tasks-board.png" alt="5-Column Kanban Board" />
      <br /><sub><b>任务与进度 · 5 列拖拽看板</b></sub>
    </td>
  </tr>
</table>

### Agent Bridge & 移动端 PWA

<table>
  <tr>
    <td width="60%" align="center" valign="top">
      <img src="docs/screenshots/agent-bridge.png" alt="Agent Bridge & Security Center" />
      <br /><sub><b>Agent Bridge · 多 Token 管理与 MCP 接入中心</b></sub>
    </td>
    <td width="20%" align="center" valign="top">
      <img src="docs/screenshots/mobile-today-light.png" alt="Mobile PWA Today Light" />
      <br /><sub><b>移动端 PWA（浅色）</b></sub>
    </td>
    <td width="20%" align="center" valign="top">
      <img src="docs/screenshots/mobile-tasks-dark.png" alt="Mobile PWA Tasks Dark" />
      <br /><sub><b>移动端任务（深色）</b></sub>
    </td>
  </tr>
</table>

---

## AI Agent 接入指南（MCP / OAuth 2.1 / REST）

登录控制台后进入 **「Agent 与安全」** 页面，即可为不同设备或 Agent（如 Claude、Gemini、Cursor、Codex 或自动化脚本）创建独立凭证并一键复制接入配置。

### 标准 OAuth 2.1 远程连接
内置完整 OAuth 2.1 授权链路（RFC 9728 / RFC 8414 自动发现、RFC 7591 动态客户端注册与 PKCE `S256` 授权码确认页），支持直接向远程 MCP 客户端填入 `https://your-domain.example/api/mcp` 进行可视化授权连接。

### Streamable HTTP MCP（Bearer Token）

```json
{
  "mcpServers": {
    "personal-console": {
      "url": "https://your-domain.example/api/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_PWC_TOKEN>"
      }
    }
  }
}
```

### 本地 Stdio MCP 桥接（零外部依赖）

```json
{
  "mcpServers": {
    "personal-console": {
      "command": "node",
      "args": ["/path/to/personal-working-console/mcp/server.mjs"],
      "env": {
        "CONSOLE_URL": "https://your-domain.example",
        "CONSOLE_TOKEN": "<YOUR_PWC_TOKEN>"
      }
    }
  }
}
```

<details>
<summary><b>查看内置全部 19 个 MCP 工具列表（Read / Write 隔离）</b></summary>

| 分类 | 工具名 | 权限 | 说明 |
| :--- | :--- | :--- | :--- |
| **上下文与日程** | `get_console_context` | `READ` | 获取今日聚焦、活跃项目、未处理灵感与最近动态 |
| | `get_schedule` | `READ` | 查询日/月/年维度的日程安排与逾期任务 |
| **灵感收件箱** | `add_idea` | `WRITE` | 记录一条新灵感，支持标签与置顶 |
| | `list_ideas` | `READ` | 检索或按状态过滤灵感列表 |
| | `update_idea` | `WRITE` | 更新灵感正文、标签、置顶或归档状态 |
| | `delete_idea` | `WRITE` | 删除指定灵感条目 |
| | `promote_idea_to_todo` | `WRITE` | 将灵感直接转化为正式任务 |
| **任务 / 子任务 / 日志** | `add_todo` | `WRITE` | 创建任务（支持 `subtasks`、项目、截止时间、标签等） |
| | `list_todos` | `READ` | 按状态、项目或关键词查询任务列表 |
| | `get_todo` | `READ` | 获取单个任务详情、子任务与工作日志 |
| | `update_todo` | `WRITE` | 更新任务字段（含 `subtasks` 全量修改与自动状态回退） |
| | `reorder_todos` | `WRITE` | 批量调整任务顺序或状态列 |
| | `delete_todo` | `WRITE` | 删除指定任务及其日志 |
| | `log_task_progress` | `WRITE` | 为任务追加进度与 Worklog 记录 |
| | `delete_task_log` | `WRITE` | 删除指定工作日志条目 |
| **项目管理** | `list_projects` | `READ` | 获取项目列表与任务统计 |
| | `create_project` | `WRITE` | 创建新项目 |
| | `update_project` | `WRITE` | 更新项目名称、描述、颜色、图标或状态 |
| | `delete_project` | `WRITE` | 删除项目并解除任务关联 |

</details>

---

## NAS / Docker 自托管部署

### 本地开发运行

```bash
npm install
npm run dev
```

访问 `http://localhost:3000` 即可体验完整功能（首次启动会自动初始化示例数据至本地 SQLite）。

### Docker Compose 生产部署

```bash
# 建议设置公网登录口令与至少 32 位 Cookie 签名密钥
export CONSOLE_PASSWORD="change-to-strong-password"
export AUTH_SECRET="$(openssl rand -hex 32)"
export HOST_PORT="8330"

docker compose up -d --build
```

| 环境变量 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `CONSOLE_PASSWORD` | 空 | Web 控制台访问密码；留空时可在控制台「Agent 与安全」页面在线设置与修改 |
| `AUTH_SECRET` | 自动持久化 | Session Cookie 签名密钥，建议生产环境显式注入 32+ 位随机串 |
| `HOST_PORT` | `3000` | 宿主机映射端口（示例容器内部固定监听 `3000`） |
| `DATA_DIR` | `/app/data` | SQLite 数据库文件（`console.db`）持久化目录 |
| `TRUST_PROXY` | `reverse-proxy` | 反向代理识别模式：`reverse-proxy` \| `cloudflare` \| `none` |

- 建议通过反向代理（Synology Reverse Proxy / Nginx / Caddy / Lucky / Cloudflare Tunnel）开启 **HTTPS**，以确保 Cookie 安全属性及 iOS PWA / 远程 OAuth MCP 正常连接。

---

## 技术栈与项目结构

| 层次 | 技术选型 |
| :--- | :--- |
| **框架与渲染** | Next.js 15 (App Router, Standalone Build) + React 19 + TypeScript |
| **样式与动效** | Tailwind CSS v4 + Framer Motion + Lucide Icons + Fontsource 离线字体 |
| **数据存储** | SQLite (`better-sqlite3`) + Drizzle ORM Schema |
| **AI 协议** | Streamable HTTP MCP (`/api/mcp`) + Stdio Bridge (`mcp/server.mjs`) + OAuth 2.1 + REST (`/api/v1/*`) |

```text
personal-working-console/
├── docs/screenshots/          # README 脱敏展示截图
├── mcp/server.mjs             # 零依赖本地 Stdio MCP 桥接脚本
├── public/                    # PWA Manifest 与多尺寸 PNG / SVG 图标
├── src/
│   ├── app/                   # 页面路由、OAuth Discovery (.well-known) 与 REST/MCP API
│   ├── components/            # 控制台壳层、视图模块（今日/日程/灵感/任务/项目/动态/Agent）与交互组件
│   └── lib/                   # SQLite DB、鉴权与 OAuth 2.1、MCP 处理器、参数校验与双语文案
├── Dockerfile
└── docker-compose.yml
```

---

## License / 许可协议

本项目采用 **[MIT + NO CLAUDE License (`MITNC-1.0`)](LICENSE)**（`SPDX-License-Identifier: LicenseRef-MITNC-1.0`）：除 Anthropic, PBC 及其关联方、代理、爬虫、训练/评测管道与相关 AI 系统（Claude 等）外，其他所有个人与组织均享有类似 MIT 的宽松使用、修改与分发权限。详情请参阅 [LICENSE](LICENSE)。
