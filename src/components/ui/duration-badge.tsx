"use client";

import React from "react";
import { Timer } from "lucide-react";
import { formatEstimatedDuration } from "@/lib/duration";
import type { Locale, TodoDTO } from "@/types/console";

export function EstimatedDurationBadge({
  todo,
  locale,
  className = "",
}: {
  todo: Pick<
    TodoDTO,
    "periodType" | "estimatedDurationValue" | "estimatedDurationUnit"
  >;
  locale: Locale;
  className?: string;
}) {
  if (todo.periodType === "year") return null;
  const label = formatEstimatedDuration(
    todo.estimatedDurationValue,
    todo.estimatedDurationUnit,
    locale
  );
  if (!label) return null;

  return (
    <span
      title={locale === "zh" ? `预计时长：${label}` : `Estimated: ${label}`}
      className={`font-mono-meta inline-flex shrink-0 items-center gap-1 rounded-md border border-indigo-500/25 bg-indigo-500/8 px-1.5 py-0.5 text-[11px] font-medium text-indigo-700 dark:border-indigo-400/25 dark:bg-indigo-400/10 dark:text-indigo-300 ${className}`}
    >
      <Timer className="h-3 w-3 shrink-0" />
      {label}
    </span>
  );
}
