"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Columns3, List, Plus, Search, Sparkles } from "lucide-react";
import type { CopyBundle } from "@/lib/i18n";
import { getLocalTodayStr, STATUS_META } from "@/lib/utils";
import type { ProjectDTO, TodoDTO, TodoStatus } from "@/types/console";
import { PriorityBadge, SourceBadge, StatusBadge } from "../ui/badges";

interface TasksViewProps {
  copy: CopyBundle;
  todos: TodoDTO[];
  projects: ProjectDTO[];
  initialProjectFilter?: string;
  onSelectTodo: (todo: TodoDTO) => void;
  onToggleTodoDone: (todo: TodoDTO) => Promise<void>;
  onChangeTodoStatus: (id: string, status: TodoStatus) => Promise<void>;
  onOpenCaptureTodo: () => void;
}

const BOARD_COLUMNS: TodoStatus[] = ["backlog", "todo", "in_progress", "done"];

export function TasksView({
  copy,
  todos,
  projects,
  initialProjectFilter = "all",
  onSelectTodo,
  onToggleTodoDone,
  onChangeTodoStatus,
  onOpenCaptureTodo,
}: TasksViewProps) {
  const [viewMode, setViewMode] = useState<"list" | "board">("list");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [projectFilter, setProjectFilter] = useState<string>(
    initialProjectFilter
  );
  const [query, setQuery] = useState("");
  const todayStr = getLocalTodayStr();

  const projectMap = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return todos.filter((t) => {
      if (statusFilter === "open" && t.status === "done") return false;
      if (
        statusFilter !== "all" &&
        statusFilter !== "open" &&
        t.status !== statusFilter
      ) {
        return false;
      }
      if (projectFilter !== "all" && t.projectId !== projectFilter) {
        return false;
      }
      if (
        q &&
        !t.title.toLowerCase().includes(q) &&
        !t.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [todos, statusFilter, projectFilter, query]);

  const t = copy.tasks;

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

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-0.5">
            {(
              [
                { id: "list", label: t.listMode, icon: List },
                { id: "board", label: t.boardMode, icon: Columns3 },
              ] as const
            ).map((mode) => {
              const Icon = mode.icon;
              const active = viewMode === mode.id;
              return (
                <button
                  key={mode.id}
                  onClick={() => setViewMode(mode.id)}
                  className={`relative flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition ${
                    active
                      ? "text-[var(--text-primary)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="tasks-view-mode-pill"
                      transition={{
                        type: "spring",
                        stiffness: 440,
                        damping: 34,
                      }}
                      className="absolute inset-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] shadow-xs"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-1.5">
                    <Icon className="h-3.5 w-3.5" />
                    {mode.label}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            onClick={onOpenCaptureTodo}
            className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium"
          >
            <Plus className="h-3.5 w-3.5" /> {copy.common.newTodo}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] py-1.5 pr-3 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-strong)]"
          />
        </div>

        <select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none"
        >
          <option value="all">{t.allProjects}</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        {viewMode === "list" && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none"
          >
            <option value="all">{t.allStatuses}</option>
            <option value="open">{t.openOnly}</option>
            {(Object.keys(STATUS_META) as TodoStatus[]).map((s) => (
              <option key={s} value={s}>
                {copy.statuses[s]}
              </option>
            ))}
          </select>
        )}
      </div>

      <AnimatePresence mode="wait">
        {viewMode === "list" ? (
          <motion.div
            key="list"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          >
            {filtered.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--border-hairline)] py-12 text-center text-xs text-[var(--text-muted)]">
                {t.empty}
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
                {filtered.map((todo) => {
                  const proj = todo.projectId
                    ? projectMap.get(todo.projectId)
                    : null;
                  const isDone = todo.status === "done";
                  const isOverdue =
                    !isDone &&
                    todo.periodType === "day" &&
                    todo.dueDate !== null &&
                    todo.dueDate < todayStr;
                  const dateTag =
                    todo.periodType !== "day"
                      ? todo.periodKey
                      : todo.dueDate
                        ? `${todo.dueDate}${todo.dueTime ? ` ${todo.dueTime}` : ""}`
                        : null;

                  return (
                    <div
                      key={todo.id}
                      className="flex items-center gap-3 px-4 py-2.5 transition hover:bg-[var(--bg-hover)]"
                    >
                      <button
                        onClick={() => onToggleTodoDone(todo)}
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition ${
                          isDone
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-[var(--border-strong)] hover:border-[var(--text-primary)]"
                        }`}
                      >
                        {isDone && <Check className="h-2.5 w-2.5" />}
                      </button>

                      <button
                        onClick={() => onSelectTodo(todo)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <span
                          className={`truncate text-[13px] font-medium ${
                            isDone
                              ? "text-[var(--text-muted)] line-through"
                              : "text-[var(--text-primary)]"
                          }`}
                        >
                          {todo.title}
                        </span>
                        {todo.isToday && (
                          <Sparkles className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                        )}
                      </button>

                      <div className="flex shrink-0 items-center gap-2">
                        <SourceBadge source={todo.source} />
                        {dateTag && (
                          <span
                            className={`font-mono-meta hidden text-[11px] sm:inline ${
                              isOverdue
                                ? "font-medium text-rose-500"
                                : "text-[var(--text-muted)]"
                            }`}
                          >
                            {dateTag}
                          </span>
                        )}
                        {proj && (
                          <span className="hidden items-center gap-1 text-[11px] text-[var(--text-muted)] md:inline-flex">
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: proj.color }}
                            />
                            {proj.name}
                          </span>
                        )}
                        <span className="hidden sm:inline-flex">
                          <PriorityBadge priority={todo.priority} copy={copy} />
                        </span>
                        <StatusBadge status={todo.status} copy={copy} />
                        <span className="font-mono-meta hidden w-9 text-right text-[11px] text-[var(--text-muted)] md:inline">
                          {todo.progress}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="board"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="flex gap-3 overflow-x-auto pb-4 lg:grid lg:grid-cols-4 lg:overflow-visible"
          >
            {BOARD_COLUMNS.map((colStatus) => {
              const meta = STATUS_META[colStatus];
              const colTodos = filtered.filter((t) => t.status === colStatus);

              return (
                <div
                  key={colStatus}
                  className="flex min-w-[260px] flex-1 flex-col rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-2.5"
                >
                  <div className="mb-2.5 flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2 w-2 rounded-full ${meta.dotClass}`}
                      />
                      <span className="text-xs font-medium text-[var(--text-primary)]">
                        {copy.statuses[colStatus]}
                      </span>
                    </div>
                    <span className="font-mono-meta text-[11px] text-[var(--text-muted)]">
                      {colTodos.length}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {colTodos.map((todo) => (
                      <div
                        key={todo.id}
                        onClick={() => onSelectTodo(todo)}
                        className="cursor-pointer rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 transition hover:border-[var(--border-strong)]"
                      >
                        <div className="text-xs font-medium leading-snug text-[var(--text-primary)]">
                          {todo.title}
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <PriorityBadge priority={todo.priority} copy={copy} />
                          <SourceBadge source={todo.source} />
                          {(todo.dueDate || todo.periodKey) && (
                            <span className="font-mono-meta text-[10px] text-[var(--text-muted)]">
                              {todo.dueDate || todo.periodKey}
                            </span>
                          )}
                        </div>

                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="mt-2.5 flex items-center justify-between border-t border-[var(--border-hairline)] pt-2"
                        >
                          <span className="font-mono-meta text-[10px] text-[var(--text-muted)]">
                            {todo.progress}%
                          </span>
                          <div className="flex gap-1">
                            {colStatus !== "in_progress" && (
                              <button
                                onClick={() =>
                                  onChangeTodoStatus(todo.id, "in_progress")
                                }
                                className="btn-secondary rounded px-2 py-0.5 text-[10px] font-medium"
                              >
                                {t.startProgress}
                              </button>
                            )}
                            {colStatus !== "done" && (
                              <button
                                onClick={() =>
                                  onChangeTodoStatus(todo.id, "done")
                                }
                                className="btn-secondary rounded px-2 py-0.5 text-[10px] font-medium"
                              >
                                {t.markDone}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
