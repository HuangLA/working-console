"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  Bot,
  Check,
  ChevronDown,
  Copy,
  KeyRound,
  Link2,
  Lock,
  Play,
  Plus,
  ShieldBan,
  ShieldCheck,
  Terminal,
  Trash2,
} from "lucide-react";
import type { CopyBundle } from "@/lib/i18n";
import {
  MCP_READ_ONLY_TOOL_NAMES,
  MCP_TOOL_COUNT,
  MCP_TOOL_NAMES,
} from "@/lib/mcp-catalog";
import { formatDateTime } from "@/lib/utils";
import type {
  AgentAuditLogDTO,
  ApiTokenDTO,
  Locale,
  OAuthConnectionDTO,
  OAuthConnectionStatus,
  TokenScope,
} from "@/types/console";
import { useToast } from "../ui/toast";

interface AgentBridgeViewProps {
  copy: CopyBundle;
  locale: Locale;
  authEnabled: boolean;
  passwordManagedByEnv: boolean;
  refreshTick?: number;
  onAuthConfigChanged: (nextEnabled: boolean) => void;
}

export function AgentBridgeView({
  copy,
  locale,
  authEnabled,
  passwordManagedByEnv,
  refreshTick,
  onAuthConfigChanged,
}: AgentBridgeViewProps) {
  const { toast } = useToast();
  const [origin, setOrigin] = useState("https://your-nas-domain.com");
  const [tokens, setTokens] = useState<ApiTokenDTO[]>([]);
  const [oauthConnections, setOauthConnections] = useState<
    OAuthConnectionDTO[]
  >([]);
  const [auditLogs, setAuditLogs] = useState<AgentAuditLogDTO[]>([]);
  const [tokenName, setTokenName] = useState("");
  const [agentName, setAgentName] = useState("");
  const [scope, setScope] = useState<TokenScope>("write");
  const [expiresInDays, setExpiresInDays] = useState<string>("90");
  const [allowedIps, setAllowedIps] = useState("");
  const [newlyCreatedToken, setNewlyCreatedToken] = useState<string | null>(
    null
  );
  const [snippetTab, setSnippetTab] = useState<
    "http_mcp" | "stdio_mcp" | "rest_api" | "agent_prompt"
  >("http_mcp");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showToolsList, setShowToolsList] = useState(false);
  const [testOutput, setTestOutput] = useState<string>("");
  const [testing, setTesting] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
    fetchTokens();
    fetchOAuthConnections();
    fetchAuditLogs();
  }, []);

  useEffect(() => {
    if (refreshTick && refreshTick > 0) {
      fetchTokens();
      fetchOAuthConnections();
      fetchAuditLogs();
    }
  }, [refreshTick]);

  async function fetchTokens() {
    const res = await fetch("/api/v1/tokens", { cache: "no-store" });
    const json = (await res.json()) as { ok?: boolean; data?: ApiTokenDTO[] };
    if (json.ok && json.data) {
      setTokens(json.data);
    }
  }

  async function fetchOAuthConnections() {
    const res = await fetch("/api/v1/oauth-connections", { cache: "no-store" });
    const json = (await res.json()) as {
      ok?: boolean;
      data?: OAuthConnectionDTO[];
    };
    if (json.ok && json.data) {
      setOauthConnections(json.data);
    }
  }

  async function handleRevokeOAuth(id: string) {
    const res = await fetch(`/api/v1/oauth-connections/${id}`, {
      method: "PATCH",
    });
    if (res.ok) {
      toast(copy.agents.oauthRevokedToast, "info");
      fetchOAuthConnections();
    }
  }

  async function handleDeleteOAuth(id: string) {
    const res = await fetch(`/api/v1/oauth-connections/${id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast(copy.agents.oauthDeletedToast, "info");
      fetchOAuthConnections();
    }
  }

  async function fetchAuditLogs() {
    const res = await fetch("/api/v1/audit", { cache: "no-store" });
    const json = (await res.json()) as {
      ok?: boolean;
      data?: AgentAuditLogDTO[];
    };
    if (json.ok && json.data) {
      setAuditLogs(json.data);
    }
  }

  async function handleCreateToken(e: React.FormEvent) {
    e.preventDefault();
    if (!tokenName.trim()) return;
    const res = await fetch("/api/v1/tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: tokenName.trim(),
        agentName: agentName.trim() || "agent",
        scope,
        allowedIps: allowedIps.trim(),
        expiresInDays: expiresInDays ? Number(expiresInDays) : null,
      }),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      data?: { token: ApiTokenDTO; rawToken: string };
      error?: string;
    };
    if (!json.ok || !json.data) {
      toast(json.error || "Failed to create token", "error");
      return;
    }
    setNewlyCreatedToken(json.data.rawToken);
    setTokens((prev) => [json.data!.token, ...prev]);
    setTokenName("");
    setAgentName("");
    setAllowedIps("");
    toast(copy.agents.tokenOnceHint);
  }

  async function handleRevokeToken(id: string) {
    const res = await fetch(`/api/v1/tokens/${id}`, { method: "DELETE" });
    if (res.ok) {
      setTokens((prev) => prev.filter((t) => t.id !== id));
      toast("Token revoked", "info");
    }
  }

  async function handleTestApi() {
    setTesting(true);
    try {
      const res = await fetch("/api/v1/context");
      const json = await res.json();
      setTestOutput(JSON.stringify(json, null, 2));
      toast("OK");
    } catch (err) {
      setTestOutput(String(err));
      toast("Failed", "error");
    } finally {
      setTesting(false);
    }
  }

  async function handleSavePassword(e: React.FormEvent) {
    e.preventDefault();
    setSavingPassword(true);
    try {
      const res = await fetch("/api/v1/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          password: newPassword,
          ...(authEnabled ? { currentPassword } : {}),
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        data?: { authEnabled: boolean };
        error?: string;
      };
      if (!res.ok || !json.ok) {
        toast(json.error || "Failed", "error");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      onAuthConfigChanged(Boolean(json.data?.authEnabled));
      toast(
        json.data?.authEnabled
          ? copy.agents.protectedBadge
          : copy.agents.unprotectedBadge
      );
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleDisablePassword() {
    setSavingPassword(true);
    try {
      const res = await fetch("/api/v1/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          disable: true,
          currentPassword,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        data?: { authEnabled: boolean };
        error?: string;
      };
      if (!res.ok || !json.ok) {
        toast(json.error || "Failed", "error");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      onAuthConfigChanged(false);
      toast(copy.agents.unprotectedBadge, "info");
    } finally {
      setSavingPassword(false);
    }
  }

  function copyText(key: string, text: string) {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast(copy.agents.copy);
    setTimeout(() => setCopiedKey(null), 1800);
  }

  const displayToken = newlyCreatedToken || "<YOUR_PWC_TOKEN>";

  const httpMcpSnippet = JSON.stringify(
    {
      mcpServers: {
        "personal-console": {
          url: `${origin}/api/mcp`,
          headers: {
            Authorization: `Bearer ${displayToken}`,
          },
        },
      },
    },
    null,
    2
  );

  const stdioMcpSnippet = JSON.stringify(
    {
      mcpServers: {
        "personal-console": {
          command: "node",
          args: ["/path/to/personal-working-console/mcp/server.mjs"],
          env: {
            CONSOLE_URL: origin,
            CONSOLE_TOKEN: displayToken,
          },
        },
      },
    },
    null,
    2
  );

  const restApiSnippet = `# 1. Get today's overview, open tasks, inbox ideas & projects
curl -s "${origin}/api/v1/context" \\
  -H "Authorization: Bearer ${displayToken}"

# 2. Push a new idea into the Idea Inbox
curl -s -X POST "${origin}/api/v1/ideas" \\
  -H "Authorization: Bearer ${displayToken}" \\
  -H "Content-Type: application/json" \\
  -d '{"title": "Idea title", "content": "Notes...", "tags": ["agent"]}'`;

  const agentPromptSnippet = `你可以连接我的 Personal Working Console（地址: ${origin}，MCP: ${origin}/api/mcp，支持标准 OAuth 2.1 或 Bearer Token: ${displayToken}）。
- 获取全局概览与今日上下文：调用 get_console_context 或 GET ${origin}/api/v1/context
- 记录与管理灵感：调用 add_idea / list_ideas / update_idea / promote_idea_to_todo / delete_idea
- 查看年月日日程：调用 get_schedule(mode="day|month|year") 或 GET ${origin}/api/v1/schedule
- 任务与子任务管理：调用 add_todo / get_todo / update_todo（支持 subtasks 子任务数组、tags、projectId、状态与进度） / reorder_todos / delete_todo
- 进度日志与项目：调用 log_task_progress / delete_task_log / list_projects / create_project / update_project / delete_project`;

  const activeSnippet =
    snippetTab === "http_mcp"
      ? httpMcpSnippet
      : snippetTab === "stdio_mcp"
        ? stdioMcpSnippet
        : snippetTab === "rest_api"
          ? restApiSnippet
          : agentPromptSnippet;

  const t = copy.agents;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-editorial text-3xl font-normal text-[var(--text-primary)]">
          {t.title}
        </h1>
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
          {t.subtitle}
        </p>
      </div>

      {/* 1. API Token Manager */}
      <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-5">
        <div className="mb-1 flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[var(--text-secondary)]" />
          <h2 className="text-sm font-medium text-[var(--text-primary)]">
            {t.tokenSection}
          </h2>
        </div>
        <p className="mb-4 text-xs text-[var(--text-muted)]">
          {t.tokenSecurityNote}
        </p>

        <form onSubmit={handleCreateToken} className="space-y-2.5">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <input
              value={tokenName}
              onChange={(e) => setTokenName(e.target.value)}
              placeholder={t.devicePlaceholder}
              className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-3 py-1.5 text-xs outline-none focus:border-[var(--border-strong)]"
            />
            <input
              value={agentName}
              onChange={(e) => setAgentName(e.target.value)}
              placeholder={t.agentPlaceholder}
              className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-3 py-1.5 text-xs outline-none focus:border-[var(--border-strong)]"
            />
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as TokenScope)}
              className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-2.5 py-1.5 text-xs outline-none"
            >
              <option value="write">{t.scopeWrite}</option>
              <option value="read">{t.scopeRead}</option>
            </select>
            <select
              value={expiresInDays}
              onChange={(e) => setExpiresInDays(e.target.value)}
              className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-2.5 py-1.5 text-xs outline-none"
            >
              <option value="30">{t.expiry30d}</option>
              <option value="90">{t.expiry90d}</option>
              <option value="">{t.expiryNever}</option>
            </select>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={allowedIps}
              onChange={(e) => setAllowedIps(e.target.value)}
              placeholder={t.allowedIpsPlaceholder}
              className="font-mono-meta flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-3 py-1.5 text-xs outline-none focus:border-[var(--border-strong)]"
            />
            <button
              type="submit"
              className="btn-primary inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium"
            >
              <Plus className="h-3.5 w-3.5" /> {t.generateToken}
            </button>
          </div>
        </form>

        {newlyCreatedToken && (
          <div className="mt-3 rounded-md border border-emerald-500/30 bg-emerald-500/[0.06] p-3">
            <div className="mb-1 flex items-center justify-between text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <span>{t.tokenOnceHint}</span>
              <button
                onClick={() => copyText("newtok", newlyCreatedToken)}
                className="btn-secondary inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px]"
              >
                {copiedKey === "newtok" ? (
                  <Check className="h-3 w-3" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                {t.copy}
              </button>
            </div>
            <code className="font-mono-meta block break-all text-xs text-[var(--text-primary)]">
              {newlyCreatedToken}
            </code>
          </div>
        )}

        <div className="mt-4 divide-y divide-[var(--border-hairline)] rounded-md border border-[var(--border-hairline)]">
          {tokens.length === 0 ? (
            <p className="p-3 text-xs text-[var(--text-muted)]">
              {t.noTokens}
            </p>
          ) : (
            tokens.map((tok) => (
              <div
                key={tok.id}
                className="flex items-center justify-between px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-[var(--text-primary)]">
                      {tok.name}
                    </span>
                    <span className="font-mono-meta rounded border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-1.5 py-0.5 text-[10px] text-emerald-600 dark:text-emerald-400">
                      {tok.agentName}
                    </span>
                    <span className="font-mono-meta rounded border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                      {tok.scope.toUpperCase()}
                    </span>
                    {tok.allowedIps && (
                      <span className="font-mono-meta text-[10px] text-[var(--text-muted)]">
                        IP: {tok.allowedIps}
                      </span>
                    )}
                  </div>
                  <div className="font-mono-meta mt-0.5 text-[11px] text-[var(--text-muted)]">
                    {tok.tokenPrefix} ·{" "}
                    {tok.lastUsedAt
                      ? `${t.lastUsed} ${formatDateTime(tok.lastUsedAt, locale)}`
                      : t.neverUsed}
                    {tok.expiresAt &&
                      ` · ${t.expiresLabel} ${formatDateTime(tok.expiresAt, locale)}`}
                  </div>
                </div>
                <button
                  onClick={() => handleRevokeToken(tok.id)}
                  className="rounded p-1.5 text-[var(--text-muted)] transition hover:text-rose-500"
                  title="Revoke"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      {/* 1.5 Authorized OAuth Apps (Gemini, etc.) */}
      <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-5">
        <div className="mb-1 flex items-center gap-2">
          <Link2 className="h-4 w-4 text-[var(--text-secondary)]" />
          <h2 className="text-sm font-medium text-[var(--text-primary)]">
            {t.oauthSection}
          </h2>
          {oauthConnections.length > 0 && (
            <span className="font-mono-meta rounded-full border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]">
              {oauthConnections.length}
            </span>
          )}
        </div>
        <p className="mb-4 text-xs text-[var(--text-muted)]">{t.oauthNote}</p>

        <div className="divide-y divide-[var(--border-hairline)] rounded-md border border-[var(--border-hairline)]">
          {oauthConnections.length === 0 ? (
            <p className="p-3 text-xs text-[var(--text-muted)]">
              {t.oauthEmpty}
            </p>
          ) : (
            oauthConnections.map((conn) => {
              const statusMeta: Record<
                OAuthConnectionStatus,
                { label: string; cls: string }
              > = {
                active: {
                  label: t.oauthStatusActive,
                  cls: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                },
                access_expired: {
                  label: t.oauthStatusAccessExpired,
                  cls: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
                },
                refresh_expired: {
                  label: t.oauthStatusRefreshExpired,
                  cls: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
                },
                revoked: {
                  label: t.oauthStatusRevoked,
                  cls: "border-[var(--border-hairline)] bg-[var(--bg-sidebar)] text-[var(--text-muted)]",
                },
              };
              const sm = statusMeta[conn.status];
              const isWrite = conn.scope.includes("mcp:write");

              return (
                <div
                  key={conn.id}
                  className="flex flex-col gap-2 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-[var(--text-primary)]">
                        {conn.clientName}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${sm.cls}`}
                      >
                        {sm.label}
                      </span>
                      <span className="font-mono-meta rounded border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                        {isWrite ? "WRITE" : "READ"}
                      </span>
                      <span className="font-mono-meta text-[10px] text-[var(--text-muted)]">
                        {conn.authMethod}
                      </span>
                    </div>
                    <div className="font-mono-meta mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
                      <span>
                        {t.oauthAuthorizedAt}{" "}
                        {formatDateTime(conn.createdAt, locale)}
                      </span>
                      <span>
                        ·{" "}
                        {conn.lastUsedAt
                          ? `${t.lastUsed} ${formatDateTime(conn.lastUsedAt, locale)}`
                          : t.neverUsed}
                      </span>
                      <span>
                        · {t.oauthAccessExpires}{" "}
                        {formatDateTime(conn.accessExpiresAt, locale)}
                      </span>
                      {conn.refreshExpiresAt && (
                        <span>
                          · {t.oauthRefreshExpires}{" "}
                          {formatDateTime(conn.refreshExpiresAt, locale)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {conn.status !== "revoked" && (
                      <button
                        type="button"
                        onClick={() => handleRevokeOAuth(conn.id)}
                        className="btn-secondary inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:text-amber-600 dark:hover:text-amber-400"
                        title={t.oauthRevokeBtn}
                      >
                        <ShieldBan className="h-3 w-3" />
                        <span>{t.oauthRevokeBtn}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteOAuth(conn.id)}
                      className="rounded p-1.5 text-[var(--text-muted)] transition hover:text-rose-500"
                      title={t.oauthDeleteBtn}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* 2. Universal AI Agent & MCP Integration */}
      <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-5">
        <div className="mb-4 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-[var(--text-secondary)]" />
            <h2 className="text-sm font-medium text-[var(--text-primary)]">
              {t.bridgeHeading}
            </h2>
          </div>

          <div className="inline-flex flex-wrap self-start rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-0.5">
            {(
              [
                { id: "http_mcp", label: t.tabHttpMcp },
                { id: "stdio_mcp", label: t.tabStdioMcp },
                { id: "rest_api", label: t.tabRestApi },
                { id: "agent_prompt", label: t.tabPrompt },
              ] as const
            ).map((tab) => {
              const active = snippetTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setSnippetTab(tab.id)}
                  className={`relative rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                    active
                      ? "text-[var(--text-primary)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="bridge-snippet-pill"
                      transition={{
                        type: "spring",
                        stiffness: 440,
                        damping: 34,
                      }}
                      className="absolute inset-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="relative rounded-md border border-[var(--border-hairline)] bg-zinc-950 p-4 text-zinc-100 selection:bg-sky-400/35 selection:text-white dark:selection:bg-sky-400/35 dark:selection:text-white">
          <button
            onClick={() => copyText("snippet", activeSnippet)}
            className="absolute top-3 right-3 inline-flex items-center gap-1 rounded border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] text-zinc-200 transition hover:bg-white/20"
          >
            {copiedKey === "snippet" ? (
              <Check className="h-3 w-3 text-emerald-400" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            {t.copyConfig}
          </button>
          <pre className="font-mono-meta overflow-x-auto pr-20 text-xs leading-relaxed text-zinc-300 selection:bg-sky-400/35 selection:text-white dark:selection:bg-sky-400/35 dark:selection:text-white">
            {activeSnippet}
          </pre>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
            <Terminal className="h-3.5 w-3.5 shrink-0" />
            <span>{t.toolsHint}</span>
            <button
              type="button"
              onClick={() => setShowToolsList((v) => !v)}
              className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              <span>
                {locale === "zh"
                  ? showToolsList
                    ? `收起工具列表`
                    : `查看全部 ${MCP_TOOL_COUNT} 个工具`
                  : showToolsList
                    ? `Hide tool list`
                    : `Show all ${MCP_TOOL_COUNT} tools`}
              </span>
              <ChevronDown
                className={`h-3 w-3 transition-transform ${showToolsList ? "rotate-180" : ""}`}
              />
            </button>
          </div>
          <button
            onClick={handleTestApi}
            disabled={testing}
            className="btn-secondary inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium"
          >
            <Play className="h-3 w-3" />
            {testing ? t.testingBtn : t.testBtn}
          </button>
        </div>

        {showToolsList && (
          <div className="mt-3 grid grid-cols-1 gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-3 sm:grid-cols-2 lg:grid-cols-3">
            {MCP_TOOL_NAMES.map((name) => {
              const isReadOnly = MCP_READ_ONLY_TOOL_NAMES.includes(name);
              return (
                <div
                  key={name}
                  className="flex items-center justify-between gap-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1.5"
                >
                  <code className="font-mono-meta truncate text-[11px] text-[var(--text-primary)]">
                    {name}
                  </code>
                  <span
                    className={`font-mono-meta shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold ${
                      isReadOnly
                        ? "bg-sky-500/10 text-sky-600 dark:text-sky-400"
                        : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                    }`}
                  >
                    {isReadOnly ? "READ" : "WRITE"}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {testOutput && (
          <pre className="font-mono-meta mt-3 max-h-52 overflow-auto rounded-md bg-zinc-950 p-3 text-[11px] text-emerald-300 selection:bg-sky-400/35 selection:text-white dark:selection:bg-sky-400/35 dark:selection:text-white">
            {testOutput}
          </pre>
        )}
      </section>

      {/* 3. Public NAS Web UI Password */}
      <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck
              className={`h-4 w-4 ${
                authEnabled ? "text-emerald-600 dark:text-emerald-400" : "text-amber-500"
              }`}
            />
            <h2 className="text-sm font-medium text-[var(--text-primary)]">
              {t.securityHeading}
            </h2>
          </div>
          <span
            className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
              authEnabled
                ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400"
            }`}
          >
            {authEnabled ? t.protectedBadge : t.unprotectedBadge}
          </span>
        </div>

        {passwordManagedByEnv ? (
          <p className="text-xs text-[var(--text-muted)]">{t.envManagedHint}</p>
        ) : (
          <form
            onSubmit={handleSavePassword}
            className="flex flex-col gap-2 sm:flex-row"
          >
            {authEnabled && (
              <div className="relative sm:w-44">
                <Lock className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder={t.currentPasswordPlaceholder}
                  className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] py-1.5 pr-3 pl-9 text-xs outline-none focus:border-[var(--border-strong)]"
                />
              </div>
            )}
            <div className="relative flex-1">
              <Lock className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={
                  authEnabled
                    ? t.passwordPlaceholderProtected
                    : t.passwordPlaceholderNew
                }
                className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] py-1.5 pr-3 pl-9 text-xs outline-none focus:border-[var(--border-strong)]"
              />
            </div>
            <button
              type="submit"
              disabled={savingPassword || newPassword.trim().length < 4}
              className="btn-primary rounded-md px-4 py-1.5 text-xs font-medium disabled:opacity-45"
            >
              {authEnabled ? t.savePassword : t.enablePassword}
            </button>
            {authEnabled && (
              <button
                type="button"
                onClick={handleDisablePassword}
                disabled={savingPassword || !currentPassword.trim()}
                className="btn-secondary rounded-md px-3.5 py-1.5 text-xs font-medium hover:text-rose-500 disabled:opacity-45"
              >
                {t.disablePassword}
              </button>
            )}
          </form>
        )}
      </section>

      {/* 4. Security Audit Log */}
      <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[var(--text-secondary)]" />
            <h2 className="text-sm font-medium text-[var(--text-primary)]">
              {t.auditHeading}
            </h2>
          </div>
          <button
            onClick={fetchAuditLogs}
            className="text-xs text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
          >
            Refresh
          </button>
        </div>

        {auditLogs.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">{t.auditEmpty}</p>
        ) : (
          <div className="max-h-56 divide-y divide-[var(--border-hairline)] overflow-y-auto rounded-md border border-[var(--border-hairline)]">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="font-mono-meta flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[11px]"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      log.statusCode < 400
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {log.statusCode}
                  </span>
                  <span className="font-medium text-[var(--text-primary)]">
                    {log.actor}
                  </span>
                  <span className="text-[var(--text-muted)]">{log.method}</span>
                  <span className="text-[var(--text-secondary)]">
                    {log.target}
                  </span>
                </div>
                <span className="text-[var(--text-muted)]">
                  {log.clientIp} · {formatDateTime(log.createdAt, locale)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
