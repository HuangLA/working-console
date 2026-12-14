"use client";

import React from "react";
import { Check, ChevronDown, ListChecks } from "lucide-react";
import { getSubtaskStats } from "@/lib/subtask-schedule";
import type { Subtask, TodoDTO } from "@/types/console";

export function SubtaskCountBadge({
  todo,
  todayStr,
  expanded = false,
  onToggleExpand,
}: {
  todo: TodoDTO;
  todayStr: string;
  expanded?: boolean;
  onToggleExpand?: (e: React.MouseEvent) => void;
}) {
  const stats = getSubtaskStats(todo, todayStr);
  if (stats.total === 0) return null;

  const badgeClass = stats.allDone
    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
    : stats.overdueCount > 0
      ? "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
      : stats.dueTodayCount > 0
        ? "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
        : "border-[var(--border-hairline)] bg-[var(--bg-sidebar)] text-[var(--text-secondary)]";

  const content = (
    <>
      <ListChecks className="h-3 w-3 shrink-0" />
      <span className="font-mono-meta">
        {stats.done}/{stats.total}
      </span>
      {stats.overdueCount > 0 && !stats.allDone && (
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
      )}
      {stats.overdueCount === 0 && stats.dueTodayCount > 0 && !stats.allDone && (
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-sky-500" />
      )}
      {onToggleExpand && (
        <ChevronDown
          className={`h-3 w-3 shrink-0 transition-transform ${
            expanded ? "rotate-180" : ""
          }`}
        />
      )}
    </>
  );

  if (onToggleExpand) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleExpand(e);
        }}
        className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium transition hover:border-[var(--border-strong)] ${badgeClass}`}
      >
        {content}
      </button>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${badgeClass}`}
    >
      {content}
    </span>
  );
}

export function InlineSubtasksPanel({
  todo,
  subtasksToShow,
  todayStr,
  hiddenCount = 0,
  onExpandAll,
  onToggleSubtask,
  onSelectTodo,
  showAllLabel,
  className = "",
}: {
  todo: TodoDTO;
  subtasksToShow: Subtask[];
  todayStr: string;
  hiddenCount?: number;
  onExpandAll?: () => void;
  onToggleSubtask: (todo: TodoDTO, subId: string) => Promise<void>;
  onSelectTodo: (todo: TodoDTO) => void;
  showAllLabel?: (n: number) => string;
  className?: string;
}) {
  if (subtasksToShow.length === 0) return null;

  return (
    <div
      className={`mt-1.5 space-y-1 border-l-2 border-[var(--border-hairline)] pl-3 ${className}`}
    >
      {subtasksToShow.map((sub) => {
        const isOverdue =
          !sub.done && Boolean(sub.dueDate) && sub.dueDate! < todayStr;
        const isDueToday = !sub.done && sub.dueDate === todayStr;

        return (
          <div
            key={sub.id}
            className="flex items-start justify-between gap-2 py-0.5 text-xs"
          >
            <div className="flex min-w-0 flex-1 items-start gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void onToggleSubtask(todo, sub.id);
                }}
                aria-label={`Toggle subtask ${sub.title}`}
                className={`mt-[2px] flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border transition ${
                  sub.done
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-[var(--border-strong)] hover:border-[var(--text-primary)]"
                }`}
              >
                {sub.done && <Check className="h-2.5 w-2.5" />}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectTodo(todo);
                }}
                className={`min-w-0 flex-1 text-left leading-snug break-words ${
                  sub.done
                    ? "text-[var(--text-muted)] line-through"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {sub.title}
              </button>
            </div>

            {sub.dueDate && (
              <span
                className={`font-mono-meta mt-[1px] shrink-0 rounded px-1.5 py-0.5 text-[10px] ${
                  isOverdue
                    ? "bg-rose-500/10 font-medium text-rose-500"
                    : isDueToday
                      ? "bg-sky-500/10 font-medium text-sky-600 dark:text-sky-400"
                      : "bg-[var(--bg-sidebar)] text-[var(--text-muted)]"
                }`}
              >
                {sub.dueDate.slice(5)}
                {sub.dueTime ? ` ${sub.dueTime}` : ""}
              </span>
            )}
          </div>
        );
      })}

      {hiddenCount > 0 && onExpandAll && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onExpandAll();
          }}
          className="font-mono-meta pt-0.5 text-[10px] text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
        >
          {showAllLabel ? showAllLabel(hiddenCount) : `+${hiddenCount}`}
        </button>
      )}
    </div>
  );
}
