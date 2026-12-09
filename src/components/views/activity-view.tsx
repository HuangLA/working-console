"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Bot, CheckSquare, FolderKanban, Lightbulb, User } from "lucide-react";
import type { CopyBundle } from "@/lib/i18n";
import { formatDateTime, isAgentSource } from "@/lib/utils";
import type { ActivityDTO, Locale } from "@/types/console";

interface ActivityViewProps {
  copy: CopyBundle;
  locale: Locale;
  activity: ActivityDTO[];
}

const ACTION_LABELS_ZH: Record<string, string> = {
  created_idea: "记录了灵感",
  promoted_idea: "将灵感转为任务",
  created_todo: "创建了任务",
  updated_todo: "更新了任务进度",
  completed_todo: "完成了任务",
  logged_progress: "记录了工作日志",
  created_project: "创建了项目",
};

const ACTION_LABELS_EN: Record<string, string> = {
  created_idea: "captured idea",
  promoted_idea: "promoted idea to task",
  created_todo: "created task",
  updated_todo: "updated",
  completed_todo: "completed",
  logged_progress: "logged progress on",
  created_project: "created project",
};

export function ActivityView({ copy, locale, activity }: ActivityViewProps) {
  const [filter, setFilter] = useState<"all" | "agents" | "me">("all");

  const filtered = useMemo(() => {
    return activity.filter((item) => {
      const agent = isAgentSource(item.actor);
      if (filter === "agents") return agent;
      if (filter === "me") return !agent;
      return true;
    });
  }, [activity, filter]);

  const t = copy.activity;
  const actionMap = locale === "zh" ? ACTION_LABELS_ZH : ACTION_LABELS_EN;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-3xl font-normal text-[var(--text-primary)]">
            {t.title}
          </h1>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            {t.subtitle}
          </p>
        </div>

        <div className="inline-flex self-start rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-0.5">
          {(
            [
              { id: "all", label: t.filterAll },
              { id: "agents", label: t.filterAgents },
              { id: "me", label: t.filterMe },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setFilter(tab.id)}
                className={`relative rounded-md px-3 py-1 text-xs font-medium transition ${
                  active
                    ? "text-[var(--text-primary)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="activity-filter-pill"
                    transition={{ type: "spring", stiffness: 440, damping: 34 }}
                    className="absolute inset-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] shadow-xs"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
        {filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-[var(--text-muted)]">
            {t.empty}
          </div>
        ) : (
          filtered.map((item) => {
            const agent = isAgentSource(item.actor);
            const EntityIcon =
              item.entityType === "idea"
                ? Lightbulb
                : item.entityType === "project"
                  ? FolderKanban
                  : CheckSquare;

            return (
              <div
                key={item.id}
                className="flex items-start justify-between gap-4 px-4 py-3 text-xs"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] ${
                      agent
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-[var(--text-secondary)]"
                    }`}
                  >
                    {agent ? (
                      <Bot className="h-3.5 w-3.5" />
                    ) : (
                      <User className="h-3.5 w-3.5" />
                    )}
                  </span>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`font-medium ${
                          agent
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-[var(--text-primary)]"
                        }`}
                      >
                        {agent ? item.actor : t.me}
                      </span>
                      <span className="text-[var(--text-muted)]">
                        {actionMap[item.action] || item.action}
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)]">
                        <EntityIcon className="h-3 w-3 text-[var(--text-muted)]" />
                        {item.entityTitle}
                      </span>
                    </div>
                    {item.summary && (
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {item.summary}
                      </p>
                    )}
                  </div>
                </div>

                <span className="font-mono-meta shrink-0 text-[11px] text-[var(--text-muted)]">
                  {formatDateTime(item.createdAt, locale)}
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
