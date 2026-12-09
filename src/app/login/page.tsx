"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowRight, Languages, Lock } from "lucide-react";
import type { Locale } from "@/types/console";

export default function LoginPage() {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>("zh");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [shakeKey, setShakeKey] = useState(0);

  useEffect(() => {
    const saved = localStorage.getItem("pwc_locale");
    if (saved === "zh" || saved === "en") {
      setLocale(saved);
    }
  }, []);

  function toggleLocale() {
    const next: Locale = locale === "zh" ? "en" : "zh";
    setLocale(next);
    localStorage.setItem("pwc_locale", next);
  }

  const isZh = locale === "zh";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!password.trim() || loading) return;
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setError(
          json.error || (isZh ? "密码不正确" : "Incorrect passcode")
        );
        setShakeKey((k) => k + 1);
        setLoading(false);
        return;
      }
      router.replace("/");
      router.refresh();
    } catch {
      setError(
        isZh ? "网络请求失败，请稍后重试" : "Network error, please try again"
      );
      setShakeKey((k) => k + 1);
      setLoading(false);
    }
  }

  return (
    <div className="surface-sidebar relative flex min-h-dvh items-center justify-center px-4 py-10">
      <motion.div
        key={shakeKey}
        initial={{ opacity: 0, y: 10 }}
        animate={
          error
            ? {
                opacity: 1,
                y: 0,
                x: [0, -7, 7, -4, 4, 0],
              }
            : { opacity: 1, y: 0 }
        }
        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-sm rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-7 shadow-sm"
      >
        <div className="mb-6 flex items-start justify-between gap-2">
          <div>
            <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-strong)] bg-[var(--bg-sidebar)]">
              <span className="font-mono-meta text-xs font-semibold">
                &gt;_
              </span>
            </div>
            <h1 className="font-editorial text-2xl font-normal text-[var(--text-primary)]">
              Personal Console
            </h1>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {isZh
                ? "NAS 公网访问已受密码保护"
                : "NAS Console protected by passcode"}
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

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="console-password"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              {isZh ? "访问密码" : "Passcode"}
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                id="console-password"
                type="password"
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  isZh ? "输入工作台密码..." : "Enter console passcode..."
                }
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] py-2 pr-3 pl-9 text-sm text-[var(--text-primary)] transition outline-none focus:border-[var(--border-strong)]"
              />
            </div>
          </div>

          {error && (
            <p className="text-xs font-medium text-rose-500">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading || !password.trim()}
            className="btn-primary flex w-full items-center justify-center gap-2 rounded-lg py-2 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span>
              {loading
                ? isZh
                  ? "解锁中..."
                  : "Unlocking..."
                : isZh
                  ? "进入工作台"
                  : "Unlock Console"}
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </form>
      </motion.div>
    </div>
  );
}
