import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const projects = sqliteTable("projects", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  color: text("color").notNull().default("#6366f1"),
  icon: text("icon").notNull().default("folder"),
  status: text("status").notNull().default("active"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const ideas = sqliteTable("ideas", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  content: text("content").notNull().default(""),
  tags: text("tags").notNull().default("[]"),
  status: text("status").notNull().default("inbox"),
  promotedTodoId: text("promoted_todo_id"),
  source: text("source").notNull().default("web"),
  pinned: integer("pinned").notNull().default(0),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const todos = sqliteTable("todos", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  status: text("status").notNull().default("todo"),
  priority: text("priority").notNull().default("medium"),
  progress: integer("progress").notNull().default(0),
  projectId: text("project_id").references(() => projects.id, {
    onDelete: "set null",
  }),
  dueDate: text("due_date"),
  dueTime: text("due_time"),
  periodType: text("period_type").notNull().default("day"),
  periodKey: text("period_key"),
  estimatedDurationValue: integer("estimated_duration_value"),
  estimatedDurationUnit: text("estimated_duration_unit"),
  isToday: integer("is_today").notNull().default(0),
  tags: text("tags").notNull().default("[]"),
  subtasks: text("subtasks").notNull().default("[]"),
  source: text("source").notNull().default("web"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
  completedAt: integer("completed_at"),
});

export const taskLogs = sqliteTable("task_logs", {
  id: text("id").primaryKey(),
  todoId: text("todo_id")
    .notNull()
    .references(() => todos.id, { onDelete: "cascade" }),
  content: text("content").notNull(),
  progressSnapshot: integer("progress_snapshot"),
  author: text("author").notNull().default("user"),
  createdAt: integer("created_at").notNull(),
});

export const activityFeed = sqliteTable("activity_feed", {
  id: text("id").primaryKey(),
  actor: text("actor").notNull(),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  entityTitle: text("entity_title").notNull(),
  summary: text("summary").notNull().default(""),
  createdAt: integer("created_at").notNull(),
});

export const apiTokens = sqliteTable("api_tokens", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  agentName: text("agent_name").notNull().default("agent"),
  scope: text("scope").notNull().default("write"),
  tokenPrefix: text("token_prefix").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  allowedIps: text("allowed_ips").notNull().default(""),
  expiresAt: integer("expires_at"),
  lastUsedAt: integer("last_used_at"),
  createdAt: integer("created_at").notNull(),
});

export const agentAuditLogs = sqliteTable("agent_audit_logs", {
  id: text("id").primaryKey(),
  tokenId: text("token_id"),
  actor: text("actor").notNull(),
  method: text("method").notNull(),
  target: text("target").notNull(),
  clientIp: text("client_ip").notNull().default("unknown"),
  statusCode: integer("status_code").notNull().default(200),
  createdAt: integer("created_at").notNull(),
});

export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const oauthClients = sqliteTable("oauth_clients", {
  clientId: text("client_id").primaryKey(),
  clientSecretHash: text("client_secret_hash"),
  clientName: text("client_name").notNull().default("MCP Client"),
  redirectUris: text("redirect_uris").notNull(),
  grantTypes: text("grant_types").notNull(),
  responseTypes: text("response_types").notNull(),
  tokenEndpointAuthMethod: text("token_endpoint_auth_method")
    .notNull()
    .default("none"),
  scope: text("scope").notNull().default("mcp:read mcp:write"),
  createdAt: integer("created_at").notNull(),
  lastUsedAt: integer("last_used_at"),
});

export const oauthCodes = sqliteTable("oauth_codes", {
  codeHash: text("code_hash").primaryKey(),
  clientId: text("client_id").notNull(),
  redirectUri: text("redirect_uri").notNull(),
  scope: text("scope").notNull(),
  resource: text("resource"),
  codeChallenge: text("code_challenge").notNull(),
  codeChallengeMethod: text("code_challenge_method").notNull().default("S256"),
  expiresAt: integer("expires_at").notNull(),
  usedAt: integer("used_at"),
  createdAt: integer("created_at").notNull(),
});

export const oauthTokens = sqliteTable("oauth_tokens", {
  id: text("id").primaryKey(),
  clientId: text("client_id").notNull(),
  clientName: text("client_name").notNull().default("MCP Client"),
  accessTokenHash: text("access_token_hash").notNull().unique(),
  prevAccessTokenHash: text("prev_access_token_hash"),
  prevAccessExpiresAt: integer("prev_access_expires_at"),
  refreshTokenHash: text("refresh_token_hash").unique(),
  scope: text("scope").notNull().default("mcp:read mcp:write"),
  resource: text("resource"),
  accessExpiresAt: integer("access_expires_at").notNull(),
  refreshExpiresAt: integer("refresh_expires_at"),
  revokedAt: integer("revoked_at"),
  lastUsedAt: integer("last_used_at"),
  createdAt: integer("created_at").notNull(),
});
