import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as {
  __pwcSqlite?: Database.Database;
  __pwcDb?: ReturnType<typeof drizzle<typeof schema>>;
};

function resolveDataDir(): string {
  const configured = process.env.DATA_DIR?.trim();
  if (configured) {
    return path.isAbsolute(configured)
      ? configured
      : path.resolve(process.cwd(), configured);
  }
  return path.resolve(process.cwd(), "data");
}

function ensureColumn(
  sqlite: Database.Database,
  table: string,
  column: string,
  definition: string
): void {
  const cols = sqlite
    .prepare(`PRAGMA table_info(${table})`)
    .all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function bootstrapSchema(sqlite: Database.Database): void {
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '#6366f1',
      icon TEXT NOT NULL DEFAULT 'folder',
      status TEXT NOT NULL DEFAULT 'active',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ideas (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      tags TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'inbox',
      promoted_todo_id TEXT,
      source TEXT NOT NULL DEFAULT 'web',
      pinned INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS todos (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'todo',
      priority TEXT NOT NULL DEFAULT 'medium',
      progress INTEGER NOT NULL DEFAULT 0,
      project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
      due_date TEXT,
      due_time TEXT,
      period_type TEXT NOT NULL DEFAULT 'day',
      period_key TEXT,
      estimated_duration_value INTEGER,
      estimated_duration_unit TEXT,
      is_today INTEGER NOT NULL DEFAULT 0,
      tags TEXT NOT NULL DEFAULT '[]',
      subtasks TEXT NOT NULL DEFAULT '[]',
      source TEXT NOT NULL DEFAULT 'web',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      completed_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS task_logs (
      id TEXT PRIMARY KEY,
      todo_id TEXT NOT NULL REFERENCES todos(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      progress_snapshot INTEGER,
      author TEXT NOT NULL DEFAULT 'user',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activity_feed (
      id TEXT PRIMARY KEY,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      entity_title TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS api_tokens (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      agent_name TEXT NOT NULL DEFAULT 'agent',
      scope TEXT NOT NULL DEFAULT 'write',
      token_prefix TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      allowed_ips TEXT NOT NULL DEFAULT '',
      expires_at INTEGER,
      last_used_at INTEGER,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agent_audit_logs (
      id TEXT PRIMARY KEY,
      token_id TEXT,
      actor TEXT NOT NULL,
      method TEXT NOT NULL,
      target TEXT NOT NULL,
      client_ip TEXT NOT NULL DEFAULT 'unknown',
      status_code INTEGER NOT NULL DEFAULT 200,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS oauth_clients (
      client_id TEXT PRIMARY KEY,
      client_secret_hash TEXT,
      client_name TEXT NOT NULL DEFAULT 'MCP Client',
      redirect_uris TEXT NOT NULL,
      grant_types TEXT NOT NULL,
      response_types TEXT NOT NULL,
      token_endpoint_auth_method TEXT NOT NULL DEFAULT 'none',
      scope TEXT NOT NULL DEFAULT 'mcp:read mcp:write',
      created_at INTEGER NOT NULL,
      last_used_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS oauth_codes (
      code_hash TEXT PRIMARY KEY,
      client_id TEXT NOT NULL,
      redirect_uri TEXT NOT NULL,
      scope TEXT NOT NULL,
      resource TEXT,
      code_challenge TEXT NOT NULL,
      code_challenge_method TEXT NOT NULL DEFAULT 'S256',
      expires_at INTEGER NOT NULL,
      used_at INTEGER,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS oauth_tokens (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL,
      client_name TEXT NOT NULL DEFAULT 'MCP Client',
      access_token_hash TEXT NOT NULL UNIQUE,
      refresh_token_hash TEXT UNIQUE,
      scope TEXT NOT NULL DEFAULT 'mcp:read mcp:write',
      resource TEXT,
      access_expires_at INTEGER NOT NULL,
      refresh_expires_at INTEGER,
      revoked_at INTEGER,
      last_used_at INTEGER,
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_todos_status ON todos(status);
    CREATE INDEX IF NOT EXISTS idx_todos_project ON todos(project_id);
    CREATE INDEX IF NOT EXISTS idx_ideas_status ON ideas(status);
    CREATE INDEX IF NOT EXISTS idx_task_logs_todo ON task_logs(todo_id);
    CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_feed(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON agent_audit_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_oauth_codes_expires ON oauth_codes(expires_at);
    CREATE INDEX IF NOT EXISTS idx_oauth_tokens_access ON oauth_tokens(access_token_hash);
    CREATE INDEX IF NOT EXISTS idx_oauth_tokens_refresh ON oauth_tokens(refresh_token_hash);
    CREATE INDEX IF NOT EXISTS idx_oauth_tokens_client ON oauth_tokens(client_id);
  `);

  // Safe column upgrades if an earlier DB exists
  ensureColumn(sqlite, "api_tokens", "scope", "TEXT NOT NULL DEFAULT 'write'");
  ensureColumn(sqlite, "api_tokens", "allowed_ips", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(sqlite, "api_tokens", "expires_at", "INTEGER");
  ensureColumn(sqlite, "todos", "due_time", "TEXT");
  ensureColumn(
    sqlite,
    "todos",
    "period_type",
    "TEXT NOT NULL DEFAULT 'day'"
  );
  ensureColumn(sqlite, "todos", "period_key", "TEXT");
  ensureColumn(sqlite, "todos", "estimated_duration_value", "INTEGER");
  ensureColumn(sqlite, "todos", "estimated_duration_unit", "TEXT");
  ensureColumn(sqlite, "todos", "sort_order", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(sqlite, "oauth_tokens", "prev_access_token_hash", "TEXT");
  ensureColumn(sqlite, "oauth_tokens", "prev_access_expires_at", "INTEGER");

  sqlite.exec(`
    CREATE INDEX IF NOT EXISTS idx_todos_due_date ON todos(due_date);
    CREATE INDEX IF NOT EXISTS idx_todos_period ON todos(period_type, period_key);
    CREATE INDEX IF NOT EXISTS idx_todos_sort_order ON todos(sort_order ASC, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_oauth_tokens_prev_access ON oauth_tokens(prev_access_token_hash);
  `);

  const sortOrderMigrated = sqlite
    .prepare("SELECT value FROM app_settings WHERE key = 'migrated_sort_order_v1'")
    .get() as { value: string } | undefined;

  if (!sortOrderMigrated) {
    const existingRows = sqlite
      .prepare("SELECT id FROM todos ORDER BY created_at DESC")
      .all() as Array<{ id: string }>;
    const updateStmt = sqlite.prepare(
      "UPDATE todos SET sort_order = ? WHERE id = ?"
    );
    const migrateTx = sqlite.transaction((rows: Array<{ id: string }>) => {
      rows.forEach((row, idx) => {
        updateStmt.run((idx + 1) * 1000, row.id);
      });
      sqlite
        .prepare(
          "INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES ('migrated_sort_order_v1', '1', ?)"
        )
        .run(Date.now());
    });
    migrateTx(existingRows);
  }

  const initialized = sqlite
    .prepare("SELECT value FROM app_settings WHERE key = 'seeded_v1'")
    .get() as { value: string } | undefined;

  if (!initialized) {
    seedInitialData(sqlite);
  }

  const scheduleSeeded = sqlite
    .prepare("SELECT value FROM app_settings WHERE key = 'seeded_schedule_v2'")
    .get() as { value: string } | undefined;

  if (!scheduleSeeded) {
    seedScheduleData(sqlite);
  }
}

function seedScheduleData(sqlite: Database.Database): void {
  const now = Date.now();
  const d = new Date();
  const todayStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const monthStr = todayStr.slice(0, 7);
  const yearStr = todayStr.slice(0, 4);

  // Backfill period_key on existing day todos with due_date
  sqlite
    .prepare(
      `UPDATE todos SET period_key = due_date WHERE period_type = 'day' AND due_date IS NOT NULL AND (period_key IS NULL OR period_key = '')`
    )
    .run();

  // Add sample times to initial today tasks if none set yet
  const todayRows = sqlite
    .prepare(
      `SELECT id, due_time FROM todos WHERE is_today = 1 AND due_date = ? ORDER BY created_at ASC`
    )
    .all(todayStr) as Array<{ id: string; due_time: string | null }>;

  if (todayRows[0] && !todayRows[0].due_time) {
    sqlite
      .prepare(`UPDATE todos SET due_time = '09:30' WHERE id = ?`)
      .run(todayRows[0].id);
  }
  if (todayRows[1] && !todayRows[1].due_time) {
    sqlite
      .prepare(`UPDATE todos SET due_time = '14:30' WHERE id = ?`)
      .run(todayRows[1].id);
  }

  // Only seed starter month/year goals if none exist yet
  const existingPeriodGoals = sqlite
    .prepare(
      `SELECT COUNT(*) as cnt FROM todos WHERE period_type IN ('month', 'year')`
    )
    .get() as { cnt: number };

  if ((existingPeriodGoals?.cnt ?? 0) === 0) {
    const insertGoal = sqlite.prepare(`
      INSERT INTO todos (
        id, title, description, status, priority, progress, project_id,
        due_date, due_time, period_type, period_key, is_today, tags, subtasks, source,
        created_at, updated_at, completed_at
      ) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?, 0, ?, '[]', 'web', ?, ?, NULL)
    `);

    insertGoal.run(
      `todo_${crypto.randomBytes(6).toString("hex")}`,
      "跑通个人工作台 NAS 公网部署与日常工作流",
      "完成容器部署、HTTPS 反代，并在电脑与手机上形成每日记录习惯。",
      "in_progress",
      "high",
      50,
      "month",
      monthStr,
      JSON.stringify(["milestone", "nas"]),
      now - 3600000,
      now
    );

    insertGoal.run(
      `todo_${crypto.randomBytes(6).toString("hex")}`,
      "建立 AI Agent 每日自动总结与灵感同步机制",
      "通过 MCP 或 REST API 让任意 AI Agent 辅助追踪每日进度与周度复盘。",
      "todo",
      "medium",
      0,
      "month",
      monthStr,
      JSON.stringify(["agent", "automation"]),
      now - 1800000,
      now
    );

    insertGoal.run(
      `todo_${crypto.randomBytes(6).toString("hex")}`,
      "年度核心目标：搭建个人知识与 AI 协同中枢",
      "把碎片灵感、项目推进与年度/月度节奏统一到一个可自托管的工作台中。",
      "in_progress",
      "high",
      35,
      "year",
      yearStr,
      JSON.stringify(["annual", "system"]),
      now - 86400000,
      now
    );

    insertGoal.run(
      `todo_${crypto.randomBytes(6).toString("hex")}`,
      "保持全年每周复盘与关键节点沉淀",
      "利用年视图热力图与月视图复盘实际推进密度。",
      "todo",
      "medium",
      10,
      "year",
      yearStr,
      JSON.stringify(["annual", "review"]),
      now - 43200000,
      now
    );
  }

  sqlite
    .prepare(
      `INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES ('seeded_schedule_v2', '1', ?)`
    )
    .run(now);
}

function seedInitialData(sqlite: Database.Database): void {
  const now = Date.now();
  const todayStr = new Date().toISOString().slice(0, 10);

  const projConsoleId = `proj_${crypto.randomBytes(6).toString("hex")}`;
  const projAgentId = `proj_${crypto.randomBytes(6).toString("hex")}`;

  const insertProject = sqlite.prepare(`
    INSERT INTO projects (id, name, description, color, icon, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 'active', ?, ?)
  `);
  insertProject.run(
    projConsoleId,
    "Personal Console",
    "个人工作台搭建与日常效率流优化",
    "#6366f1",
    "sparkles",
    now - 86400000,
    now
  );
  insertProject.run(
    projAgentId,
    "AI Agent Workflow",
    "连接本地 AI Agent、MCP 客户端与自动化脚本",
    "#10b981",
    "bot",
    now - 43200000,
    now
  );

  const todo1 = `todo_${crypto.randomBytes(6).toString("hex")}`;
  const todo2 = `todo_${crypto.randomBytes(6).toString("hex")}`;
  const todo3 = `todo_${crypto.randomBytes(6).toString("hex")}`;

  const insertTodo = sqlite.prepare(`
    INSERT INTO todos (
      id, title, description, status, priority, progress, project_id,
      due_date, is_today, tags, subtasks, source, created_at, updated_at, completed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertTodo.run(
    todo1,
    "在 NAS 上部署 Personal Working Console",
    "使用 docker-compose 启动服务，配置公网 HTTPS 反向代理，并设置访问密码保护个人数据。",
    "in_progress",
    "high",
    60,
    projConsoleId,
    todayStr,
    1,
    JSON.stringify(["nas", "deploy"]),
    JSON.stringify([
      { id: "sub_1", title: "挂载 /app/data 持久化 SQLite", done: true },
      { id: "sub_2", title: "在 Agent & 安全页设置登录密码", done: false },
      { id: "sub_3", title: "手机端添加到主屏幕 (PWA)", done: false },
    ]),
    "web",
    now - 7200000,
    now - 1800000,
    null
  );

  insertTodo.run(
    todo2,
    "为 AI Agent 生成强鉴权 Token 并接入 MCP",
    "前往 Agent 与安全中心创建带作用域和可选 IP 限制的 Token，支持任意 MCP 客户端或 REST 脚本接入。",
    "todo",
    "urgent",
    15,
    projAgentId,
    todayStr,
    1,
    JSON.stringify(["agent", "mcp"]),
    JSON.stringify([
      { id: "sub_4", title: "创建 AI Agent API Token", done: false },
      { id: "sub_5", title: "通过 MCP 或 /api/v1/context 验证连通性", done: false },
    ]),
    "web",
    now - 3600000,
    now - 900000,
    null
  );

  insertTodo.run(
    todo3,
    "整理本周工作复盘与下一步规划",
    "查看协同动态时间线里自己和 AI Agent 共同推进的记录。",
    "backlog",
    "medium",
    0,
    projConsoleId,
    null,
    0,
    JSON.stringify(["weekly"]),
    JSON.stringify([]),
    "agent",
    now - 1800000,
    now - 1800000,
    null
  );

  sqlite
    .prepare(
      `INSERT INTO task_logs (id, todo_id, content, progress_snapshot, author, created_at) VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      `log_${crypto.randomBytes(6).toString("hex")}`,
      todo1,
      "已完成工作台初始化，REST API 与 Streamable HTTP MCP 已就绪。",
      60,
      "user",
      now - 1800000
    );

  const idea1 = `idea_${crypto.randomBytes(6).toString("hex")}`;
  const idea2 = `idea_${crypto.randomBytes(6).toString("hex")}`;

  const insertIdea = sqlite.prepare(`
    INSERT INTO ideas (id, title, content, tags, status, promoted_todo_id, source, pinned, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'inbox', NULL, ?, ?, ?, ?)
  `);

  insertIdea.run(
    idea1,
    "让 AI Agent 每天晚上自动汇总当天完成的 Todo 并写入一条复盘灵感",
    "可以调用 GET /api/v1/context 获取今日任务完成情况，再用 POST /api/v1/ideas 写入总结。",
    JSON.stringify(["automation", "agent"]),
    "agent",
    1,
    now - 5400000,
    now - 5400000
  );

  insertIdea.run(
    idea2,
    "iOS 快捷指令：锁屏一键语音转文字发送灵感",
    "配合 POST /api/v1/ideas + Bearer Token，通勤路上也能 2 秒记灵感。",
    JSON.stringify(["mobile", "shortcut"]),
    "web",
    0,
    now - 2400000,
    now - 2400000
  );

  const insertActivity = sqlite.prepare(`
    INSERT INTO activity_feed (id, actor, action, entity_type, entity_id, entity_title, summary, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertActivity.run(
    `act_${crypto.randomBytes(6).toString("hex")}`,
    "agent",
    "created_idea",
    "idea",
    idea1,
    "让 AI Agent 每天晚上自动汇总当天完成的 Todo 并写入一条复盘灵感",
    "自动记录了一条自动化工作流灵感",
    now - 5400000
  );

  insertActivity.run(
    `act_${crypto.randomBytes(6).toString("hex")}`,
    "user",
    "logged_progress",
    "todo",
    todo1,
    "在 NAS 上部署 Personal Working Console",
    "进度更新至 60%",
    now - 1800000
  );

  sqlite
    .prepare(
      `INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES ('seeded_v1', '1', ?)`
    )
    .run(now);
}

export function getSqlite(): Database.Database {
  if (globalForDb.__pwcSqlite) {
    return globalForDb.__pwcSqlite;
  }

  const dataDir = resolveDataDir();
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, "console.db");

  const sqlite = new Database(dbPath);
  bootstrapSchema(sqlite);

  globalForDb.__pwcSqlite = sqlite;
  return sqlite;
}

export function getDb() {
  if (globalForDb.__pwcDb) {
    return globalForDb.__pwcDb;
  }
  const sqlite = getSqlite();
  const db = drizzle(sqlite, { schema });
  globalForDb.__pwcDb = db;
  return db;
}
