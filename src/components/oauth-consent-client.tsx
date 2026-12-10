"use client";

import React, { useEffect, useState } from "react";
import { Check, Languages, Lock, ShieldCheck, X } from "lucide-react";
import type { Locale } from "@/types/console";

interface OAuthConsentClientProps {
  clientId: string;
  clientName: string;
  redirectUri: string;
  callbackOrigin: string;
  state: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  initialScope: string;
  resource: string;
  authEnabled: boolean;
  initiallyAuthenticated: boolean;
}

export function OAuthConsentClient(props: OAuthConsentClientProps) {
  const [locale, setLocale] = useState<Locale>("zh");
  const [selectedScope, setSelectedScope] = useState<string>(
    props.initialScope.includes("mcp:write") ? "mcp:read mcp:write" : "mcp:read"
  );
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState<"approve" | "deny" | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const saved = localStorage.getItem("pwc_locale");
    if (saved === "zh" || saved === "en") {
      setLocale(saved);
    }
  }, []);

  const isZh = locale === "zh";

  function toggleLocale() {
    const next: Locale = isZh ? "en" : "zh";
    setLocale(next);
    localStorage.setItem("pwc_locale", next);
  }

  async function submitDecision(decision: "approve" | "deny") {
    if (loading) return;
    setLoading(decision);
    setError("");

    try {
      const res = await fetch("/api/oauth/authorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: props.clientId,
          redirectUri: props.redirectUri,
          state: props.state,
          codeChallenge: props.codeChallenge,
          codeChallengeMethod: props.codeChallengeMethod,
          scope: selectedScope,
          resource: props.resource,
          decision,
          password: decision === "approve" ? password : "",
        }),
      });

      const json = (await res.json()) as {
        ok?: boolean;
        redirectUrl?: string;
        error?: string;
      };

      if (!res.ok || !json.ok || !json.redirectUrl) {
        setError(
          json.error ||
            (isZh ? "授权失败，请检查密码后重试" : "Authorization failed")
        );
        setLoading(null);
        return;
      }

      window.location.href = json.redirectUrl;
    } catch {
      setError(
        isZh
          ? "网络错误，无法完成授权"
          : "Network error while completing authorization"
      );
      setLoading(null);
    }
  }

  const needsPasscode = props.authEnabled && !props.initiallyAuthenticated;

  return (
    <div className="surface-sidebar relative flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-7 shadow-sm">
        <div className="mb-5 flex items-start justify-between gap-2">
          <div>
            <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-strong)] bg-[var(--bg-sidebar)]">
              <ShieldCheck className="h-4 w-4 text-[var(--text-primary)]" />
            </div>
            <h1 className="font-editorial text-2xl font-normal text-[var(--text-primary)]">
              {isZh ? "授权 AI Agent 访问" : "Authorize MCP Access"}
            </h1>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {isZh
                ? "确认将 Personal Console 的 MCP 权限授予以下客户端"
                : "Review permissions requested for Personal Console MCP"}
            </p>
          </div>

          <button
            type="button"
            onClick={toggleLocale}
            className="btn-secondary inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)]"
          >
            <Languages className="h-3 w-3" />
            {isZh ? "EN" : "中文"}
          </button>
        </div>

        <div className="mb-5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-3.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--text-muted)]">
              {isZh ? "请求应用" : "Client"}
            </span>
            <span className="font-medium text-[var(--text-primary)]">
              {props.clientName}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[var(--text-muted)]">
              {isZh ? "回调域名" : "Callback"}
            </span>
            <span className="font-mono-meta truncate text-[11px] text-[var(--text-secondary)]">
              {props.callbackOrigin}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[var(--text-muted)]">Client ID</span>
            <span className="font-mono-meta truncate text-[11px] text-[var(--text-muted)]">
              {props.clientId}
            </span>
          </div>
        </div>

        <div className="mb-5 space-y-2">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            {isZh ? "授予权限范围" : "Granted Scope"}
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-3 transition hover:border-[var(--border-strong)]">
            <input
              type="radio"
              name="oauth-scope"
              checked={selectedScope === "mcp:read mcp:write"}
              onChange={() => setSelectedScope("mcp:read mcp:write")}
              className="mt-0.5 accent-[var(--text-primary)]"
            />
            <div className="text-xs">
              <div className="font-medium text-[var(--text-primary)]">
                {isZh
                  ? "完整读写权限 (mcp:read mcp:write)"
                  : "Read & Write Access (mcp:read mcp:write)"}
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                {isZh
                  ? "读取日程、任务、灵感与项目，并允许新增或更新进度与记录。"
                  : "Read context/schedule/tasks and create or update todos, ideas, and worklogs."}
              </div>
            </div>
          </label>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-3 transition hover:border-[var(--border-strong)]">
            <input
              type="radio"
              name="oauth-scope"
              checked={selectedScope === "mcp:read"}
              onChange={() => setSelectedScope("mcp:read")}
              className="mt-0.5 accent-[var(--text-primary)]"
            />
            <div className="text-xs">
              <div className="font-medium text-[var(--text-primary)]">
                {isZh ? "仅只读权限 (mcp:read)" : "Read-Only Access (mcp:read)"}
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                {isZh
                  ? "仅允许查询任务、灵感、日程与项目统计，禁止修改数据。"
                  : "Read tasks, ideas, schedule, and projects only; writes are blocked."}
              </div>
            </div>
          </label>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitDecision("approve");
          }}
          className="space-y-4"
        >
          {needsPasscode && (
            <div>
              <label
                htmlFor="oauth-console-password"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                {isZh
                  ? "输入工作台密码以确认身份"
                  : "Enter Console Passcode to Confirm"}
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  id="oauth-console-password"
                  type="password"
                  autoFocus
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    isZh ? "工作台访问密码..." : "Console passcode..."
                  }
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] py-2 pr-3 pl-9 text-sm text-[var(--text-primary)] transition outline-none focus:border-[var(--border-strong)]"
                />
              </div>
            </div>
          )}

          {error && (
            <p className="text-xs font-medium text-rose-500">{error}</p>
          )}

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={loading !== null}
              onClick={() => void submitDecision("deny")}
              className="btn-secondary flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium disabled:opacity-50"
            >
              <X className="h-3.5 w-3.5" />
              {isZh ? "拒绝" : "Deny"}
            </button>

            <button
              type="submit"
              disabled={
                loading !== null || (needsPasscode && !password.trim())
              }
              className="btn-primary flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Check className="h-3.5 w-3.5" />
              {loading === "approve"
                ? isZh
                  ? "授权中..."
                  : "Authorizing..."
                : isZh
                  ? "批准授权"
                  : "Approve"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
