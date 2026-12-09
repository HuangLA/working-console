"use client";

import React from "react";
import { Bot } from "lucide-react";
import type { CopyBundle } from "@/lib/i18n";
import { cn, isAgentSource, PRIORITY_META, STATUS_META } from "@/lib/utils";
import type { TodoPriority, TodoStatus } from "@/types/console";

export function StatusBadge({
  status,
  copy,
}: {
  status: TodoStatus;
  copy?: CopyBundle;
}) {
  const meta = STATUS_META[status] || STATUS_META.todo;
  const label = copy ? copy.statuses[status] : meta.label;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-[11px] font-medium",
        meta.badgeClass
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", meta.dotClass)} />
      {label}
    </span>
  );
}

export function PriorityBadge({
  priority,
  copy,
}: {
  priority: TodoPriority;
  copy?: CopyBundle;
}) {
  const meta = PRIORITY_META[priority] || PRIORITY_META.medium;
  const label = copy ? copy.priorities[priority] : meta.label;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium",
        meta.badgeClass
      )}
    >
      {label}
    </span>
  );
}

export function SourceBadge({ source }: { source: string }) {
  if (!isAgentSource(source)) return null;
  return (
    <span className="font-mono-meta inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
      <Bot className="h-2.5 w-2.5" />
      {source}
    </span>
  );
}
