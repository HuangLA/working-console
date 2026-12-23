"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  Plus,
  ShieldAlert,
} from "lucide-react";
import type { CopyBundle } from "@/lib/i18n";
import {
  getEffectiveTimeForDate,
  getOverdueSubtasks,
  getSubtasksForDate,
  getTodoScheduledDates,
  isTodoActiveForToday,
  isTodoOverdue,
} from "@/lib/subtask-schedule";
import {
  addDays,
  addMonths,
  formatDateKey,
  formatRelativeTime,
  getLocalTodayStr,
  isAgentSource,
  parseDateKey,
} from "@/lib/utils";
import type {
  ActivityDTO,
  IdeaDTO,
  Locale,
  NavTab,
  ProjectDTO,
  Subtask,
  TodoDTO,
  TodoPeriodType,
  TodoPriority,
} from "@/types/console";
import { PriorityBadge, SourceBadge, StatusBadge } from "../ui/badges";
import { EstimatedDurationBadge } from "../ui/duration-badge";
import { InlineSubtasksPanel, SubtaskCountBadge } from "../ui/subtask-badge";

interface TodayViewProps {
  copy: CopyBundle;
  locale: Locale;
  todos: TodoDTO[];
  ideas: IdeaDTO[];
  projects: ProjectDTO[];
  activity: ActivityDTO[];
  authEnabled: boolean;
  onNavigate: (tab: NavTab) => void;
  onOpenScheduleDate: (
    dateStr: string,
    mode?: "day" | "month" | "year"
  ) => void;
  onOpenCapture: (mode: "idea" | "todo") => void;
  onSelectTodo: (todo: TodoDTO) => void;
  onSelectIdea: (idea: IdeaDTO) => void;
  onToggleTodoDone: (todo: TodoDTO) => Promise<void>;
  onToggleSubtask: (todo: TodoDTO, subId: string) => Promise<void>;
  onUpdateTodo: (
    id: string,
    patch: Partial<{
      dueDate: string | null;
      isToday: boolean;
      subtasks: Subtask[];
    }>
  ) => Promise<void>;
  onCreateTodo: (input: {
    title: string;
    description: string;
    priority: TodoPriority;
    projectId: string | null;
    dueDate: string | null;
    dueTime: string | null;
    periodType: TodoPeriodType;
    periodKey: string | null;
    isToday: boolean;
    tags: string[];
  }) => Promise<void>;
  onPromoteIdea: (id: string) => Promise<void>;
}

export function TodayView({
  copy,
  locale,
  todos,
  ideas,
  projects,
  activity,
  authEnabled,
  onNavigate,
  onOpenScheduleDate,
  onOpenCapture,
  onSelectTodo,
  onSelectIdea,
  onToggleTodoDone,
  onToggleSubtask,
  onUpdateTodo,
  onCreateTodo,
  onPromoteIdea,
}: TodayViewProps) {
  const [inlineTitle, setInlineTitle] = useState("");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const todayStr = getLocalTodayStr();
  const monthKey = todayStr.slice(0, 7);

  function toggleExpand(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // Mini Calendar Widget state
  const [calMode, setCalMode] = useState<"week" | "month">("week");
  const [selectedWeekDate, setSelectedWeekDate] = useState<string | null>(null);
  const [calMonth, setCalMonth] = useState<string>(monthKey);
  const [selectedMonthDate, setSelectedMonthDate] = useState<string>(todayStr);

  const weekDays = useMemo(() => {
    const todayDate = parseDateKey(todayStr);
    const monOffset = (todayDate.getDay() + 6) % 7;
    const monday = addDays(todayStr, -monOffset);
    return Array.from({ length: 7 }, (_, idx) => {
      const dateStr = addDays(monday, idx);
      return {
        dateStr,
        dayNum: Number(dateStr.slice(8, 10)),
        weekday: copy.schedule.weekdaysShort[idx] ?? "",
      };
    });
  }, [todayStr, copy.schedule.weekdaysShort]);

  const weekDaySet = useMemo(
    () => new Set(weekDays.map((d) => d.dateStr)),
    [weekDays]
  );

  const dayTasksMap = useMemo(() => {
    const map: Record<string, TodoDTO[]> = {};
    for (const item of todos) {
      for (const dateStr of getTodoScheduledDates(item)) {
        const list = map[dateStr] || [];
        if (!list.some((x) => x.id === item.id)) {
          list.push(item);
          map[dateStr] = list;
        }
      }
    }
    for (const key of Object.keys(map)) {
      map[key]!.sort((a, b) => {
        if (a.status === "done" && b.status !== "done") return 1;
        if (a.status !== "done" && b.status === "done") return -1;
        const ta = getEffectiveTimeForDate(a, key);
        const tb = getEffectiveTimeForDate(b, key);
        if (ta && tb) return ta.localeCompare(tb);
        if (ta) return -1;
        if (tb) return 1;
        return b.updatedAt - a.updatedAt;
      });
    }
    return map;
  }, [todos]);

  const weekOpenTodos = useMemo(() => {
    const firstWeekDate = (item: TodoDTO) =>
      getTodoScheduledDates(item).find((d) => weekDaySet.has(d)) || "";

    return todos
      .filter(
        (item) =>
          item.status !== "done" &&
          getTodoScheduledDates(item).some((d) => weekDaySet.has(d))
      )
      .sort((a, b) => {
        const da = firstWeekDate(a);
        const db = firstWeekDate(b);
        const dc = da.localeCompare(db);
        if (dc !== 0) return dc;
        const ta = getEffectiveTimeForDate(a, da);
        const tb = getEffectiveTimeForDate(b, db);
        if (ta && tb) return ta.localeCompare(tb);
        if (ta) return -1;
        if (tb) return 1;
        return b.updatedAt - a.updatedAt;
      });
  }, [todos, weekDaySet]);

  const displayedWeekTodos = useMemo(() => {
    if (selectedWeekDate) {
      return dayTasksMap[selectedWeekDate] ?? [];
    }
    return weekOpenTodos;
  }, [selectedWeekDate, dayTasksMap, weekOpenTodos]);

  const calMonthCells = useMemo(() => {
    const [y, m] = calMonth.split("-").map(Number);
    const firstDay = new Date(y, m - 1, 1);
    const daysInMonth = new Date(y, m, 0).getDate();
    const leadingBlanks = (firstDay.getDay() + 6) % 7;
    const cells: Array<{ dateStr: string; dayNum: number } | null> = [];
    for (let i = 0; i < leadingBlanks; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        dateStr: formatDateKey(new Date(y, m - 1, d)),
        dayNum: d,
      });
    }
    return cells;
  }, [calMonth]);

  const monthOpenCount = useMemo(() => {
    return todos.filter(
      (item) =>
        item.status !== "done" &&
        (getTodoScheduledDates(item).some((d) => d.startsWith(calMonth)) ||
          (item.periodType === "month" && item.periodKey === calMonth))
    ).length;
  }, [todos, calMonth]);

  const calMonthTitle = useMemo(() => {
    const [y, m] = calMonth.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString(
      locale === "zh" ? "zh-CN" : "en-US",
      { year: "numeric", month: "short" }
    );
  }, [calMonth, locale]);

  const todayTodos = todos
    .filter((item) => isTodoActiveForToday(item, todayStr))
    .sort((a, b) => {
      if (a.status === "done" && b.status !== "done") return 1;
      if (a.status !== "done" && b.status === "done") return -1;
      const ta = getEffectiveTimeForDate(a, todayStr);
      const tb = getEffectiveTimeForDate(b, todayStr);
      if (ta && tb) return ta.localeCompare(tb);
      if (ta) return -1;
      if (tb) return 1;
      return b.updatedAt - a.updatedAt;
    });

  const overdueTodos = todos.filter((item) => isTodoOverdue(item, todayStr));

  const monthGoals = todos.filter(
    (item) => item.periodType === "month" && item.periodKey === monthKey
  );

  const todayDone = todayTodos.filter((t) => t.status === "done").length;
  const todayPct = todayTodos.length
    ? Math.round((todayDone / todayTodos.length) * 100)
    : 0;

  const inProgressTodos = todos.filter((t) => t.status === "in_progress");
  const inboxIdeas = ideas.filter((i) => i.status === "inbox");
  const activeProjects = projects.filter((p) => p.status === "active");
  const projectMap = new Map(projects.map((p) => [p.id, p]));

  const dateLabel = new Date().toLocaleDateString(
    locale === "zh" ? "zh-CN" : "en-US",
    {
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "long",
    }
  );

  const t = copy.today;

  async function handleInlineAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!inlineTitle.trim()) return;
    await onCreateTodo({
      title: inlineTitle.trim(),
      description: "",
      priority: "medium",
      projectId: null,
      dueDate: todayStr,
      dueTime: null,
      periodType: "day",
      periodKey: todayStr,
      isToday: true,
      tags: [],
    });
    setInlineTitle("");
  }

  return (
    <div className="space-y-6">
      {/* Editorial Greeting Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono-meta text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            {dateLabel}
          </p>
          <h1 className="font-editorial mt-0.5 text-3xl font-normal text-[var(--text-primary)] sm:text-4xl">
            {t.title}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onNavigate("schedule")}
            className="btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
          >
            <Calendar className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            {t.openScheduleLink}
          </button>
          <button
            onClick={() => onOpenCapture("idea")}
            className="btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
          >
            <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
            {copy.common.newIdea}
          </button>
          <button
            onClick={() => onOpenCapture("todo")}
            className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium"
          >
            <Plus className="h-3.5 w-3.5" />
            {copy.common.newTodo}
          </button>
        </div>
      </div>

      {/* Security Reminder Banner */}
      {!authEnabled && (
        <div className="flex flex-col gap-2 rounded-lg border border-amber-500/30 bg-amber-500/[0.06] px-3.5 py-2.5 text-xs text-amber-700 sm:flex-row sm:items-center sm:justify-between dark:text-amber-300">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-500" />
            <span>{t.securityBanner}</span>
          </div>
          <button
            onClick={() => onNavigate("agents")}
            className="inline-flex shrink-0 items-center gap-1 self-start rounded-md border border-amber-500/30 px-2.5 py-1 font-medium transition hover:bg-amber-500/10 sm:self-auto"
          >
            {t.goSetPassword} <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* fal-style Single Unified Hairline-Partitioned Metrics Bar */}
      <div className="grid grid-cols-2 divide-x divide-y divide-[var(--border-hairline)] overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] lg:grid-cols-4 lg:divide-y-0">
        <div className="p-4">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">
            {t.completionRate}
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono-meta text-2xl font-medium text-[var(--text-primary)]">
              {todayPct}%
            </span>
            <span className="font-mono-meta text-xs text-[var(--text-muted)]">
              {t.itemsCount(todayDone, todayTodos.length)}
            </span>
          </div>
        </div>

        <button
          onClick={() => onNavigate("tasks")}
          className="p-4 text-left transition hover:bg-[var(--bg-hover)]"
        >
          <div className="text-[11px] font-medium text-[var(--text-muted)]">
            {t.inProgress}
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono-meta text-2xl font-medium text-[var(--text-primary)]">
              {inProgressTodos.length}
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">
              {t.viewListBoard}
            </span>
          </div>
        </button>

        <button
          onClick={() => onNavigate("inbox")}
          className="p-4 text-left transition hover:bg-[var(--bg-hover)]"
        >
          <div className="text-[11px] font-medium text-[var(--text-muted)]">
            {t.pendingIdeas}
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono-meta text-2xl font-medium text-[var(--text-primary)]">
              {inboxIdeas.length}
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">
              {t.promoteHint}
            </span>
          </div>
        </button>

        <button
          onClick={() => onNavigate("agents")}
          className="p-4 text-left transition hover:bg-[var(--bg-hover)]"
        >
          <div className="text-[11px] font-medium text-[var(--text-muted)]">
            {t.activeProjectsAgent}
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono-meta text-2xl font-medium text-[var(--text-primary)]">
              {activeProjects.length}
            </span>
            <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
              {t.mcpReady}
            </span>
          </div>
        </button>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Overdue + Today's Focus Flat List */}
        <section className="space-y-4 lg:col-span-7">
          {overdueTodos.length > 0 && (
            <div className="overflow-hidden rounded-lg border border-rose-500/25 bg-rose-500/[0.03]">
              <div className="flex items-center justify-between border-b border-rose-500/15 px-3.5 py-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                  <AlertCircle className="h-3.5 w-3.5" />
                  {t.overdueHeading} ({overdueTodos.length})
                </span>
              </div>
              <div className="divide-y divide-rose-500/10">
                {overdueTodos.map((item) => {
                  const parentOverdue =
                    item.periodType === "day" &&
                    item.dueDate !== null &&
                    item.dueDate < todayStr;
                  const overdueSubs = getOverdueSubtasks(item, todayStr);
                  return (
                    <div key={item.id} className="px-3.5 py-2 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 flex-1 items-start gap-2.5">
                          <button
                            onClick={() => onToggleTodoDone(item)}
                            className="mt-[2px] h-4 w-4 shrink-0 rounded-full border border-rose-400/70"
                          />
                          <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <button
                              onClick={() => onSelectTodo(item)}
                              className="min-w-0 text-left leading-snug font-medium break-words text-[var(--text-primary)] hover:underline"
                            >
                              {item.title}
                            </button>
                            {parentOverdue && item.dueDate && (
                              <span className="font-mono-meta shrink-0 text-[11px] text-rose-500">
                                {item.dueDate}
                              </span>
                            )}
                            <SubtaskCountBadge
                              todo={item}
                              todayStr={todayStr}
                              expanded={expandedIds.has(`od-${item.id}`)}
                              onToggleExpand={() => toggleExpand(`od-${item.id}`)}
                            />
                            <EstimatedDurationBadge todo={item} locale={locale} />
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            const patch: Partial<{
                              dueDate: string | null;
                              isToday: boolean;
                              subtasks: Subtask[];
                            }> = { isToday: true };
                            if (parentOverdue) {
                              patch.dueDate = todayStr;
                            }
                            if (overdueSubs.length > 0) {
                              patch.subtasks = item.subtasks.map((s) =>
                                !s.done && s.dueDate && s.dueDate < todayStr
                                  ? { ...s, dueDate: todayStr }
                                  : s
                              );
                            }
                            onUpdateTodo(item.id, patch);
                          }}
                          className="btn-secondary shrink-0 rounded px-2 py-0.5 text-[11px] font-medium"
                        >
                          {t.moveToToday}
                        </button>
                      </div>
                      {(expandedIds.has(`od-${item.id}`)
                        ? item.subtasks.length > 0
                        : overdueSubs.length > 0) && (
                        <InlineSubtasksPanel
                          todo={item}
                          subtasksToShow={
                            expandedIds.has(`od-${item.id}`)
                              ? item.subtasks
                              : overdueSubs
                          }
                          todayStr={todayStr}
                          hiddenCount={
                            expandedIds.has(`od-${item.id}`)
                              ? 0
                              : item.subtasks.length - overdueSubs.length
                          }
                          onExpandAll={() => toggleExpand(`od-${item.id}`)}
                          onToggleSubtask={onToggleSubtask}
                          onSelectTodo={onSelectTodo}
                          className="ml-6"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {t.focusHeading}
              </h2>
              <button
                onClick={() => onNavigate("tasks")}
                className="text-xs text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
              >
                {t.allTasksLink}
              </button>
            </div>

            <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
              {todayTodos.length === 0 ? (
                <div className="py-10 text-center text-xs text-[var(--text-muted)]">
                  {t.emptyFocus}
                </div>
              ) : (
                todayTodos.map((todo) => {
                  const proj = todo.projectId
                    ? projectMap.get(todo.projectId)
                    : null;
                  const isDone = todo.status === "done";
                  const effTime = getEffectiveTimeForDate(todo, todayStr);
                  const todaySubs = getSubtasksForDate(todo, todayStr);
                  const isExpanded = expandedIds.has(todo.id);
                  const shownSubs = isExpanded ? todo.subtasks : todaySubs;

                  return (
                    <div
                      key={todo.id}
                      className="px-3.5 py-2.5 transition hover:bg-[var(--bg-hover)]"
                    >
                      <div className="flex items-start gap-3">
                        <button
                          onClick={() => onToggleTodoDone(todo)}
                          className={`mt-[2px] flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition ${
                            isDone
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : "border-[var(--border-strong)] hover:border-[var(--text-primary)]"
                          }`}
                          aria-label="Toggle done"
                        >
                          {isDone && <Check className="h-2.5 w-2.5" />}
                        </button>

                        <button
                          onClick={() => onSelectTodo(todo)}
                          className="flex min-w-0 flex-1 items-start gap-2 text-left"
                        >
                          {effTime && (
                            <span className="font-mono-meta mt-[2px] shrink-0 text-[11px] text-[var(--text-muted)]">
                              {effTime}
                            </span>
                          )}
                          <span
                            className={`min-w-0 flex-1 text-[13px] leading-snug font-medium break-words ${
                              isDone
                                ? "text-[var(--text-muted)] line-through"
                                : "text-[var(--text-primary)]"
                            }`}
                          >
                            {todo.title}
                          </span>
                        </button>

                        <div className="flex shrink-0 items-center gap-2 pt-[1px]">
                          <SubtaskCountBadge
                            todo={todo}
                            todayStr={todayStr}
                            expanded={isExpanded}
                            onToggleExpand={() => toggleExpand(todo.id)}
                          />
                          <EstimatedDurationBadge todo={todo} locale={locale} />
                          <SourceBadge source={todo.source} />
                          {proj && (
                            <span className="hidden items-center gap-1 text-[11px] text-[var(--text-muted)] sm:inline-flex">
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
                          <span className="hidden md:inline-flex">
                            <StatusBadge status={todo.status} copy={copy} />
                          </span>
                        </div>
                      </div>

                      {shownSubs.length > 0 && (
                        <InlineSubtasksPanel
                          todo={todo}
                          subtasksToShow={shownSubs}
                          todayStr={todayStr}
                          hiddenCount={
                            isExpanded
                              ? 0
                              : todo.subtasks.length - shownSubs.length
                          }
                          onExpandAll={() => toggleExpand(todo.id)}
                          onToggleSubtask={onToggleSubtask}
                          onSelectTodo={onSelectTodo}
                          className="ml-7"
                        />
                      )}
                    </div>
                  );
                })
              )}

              {/* Quiet Inline Quick-Add */}
              <form
                onSubmit={handleInlineAdd}
                className="flex items-center gap-2.5 bg-[var(--bg-sidebar)] px-3.5 py-2"
              >
                <Plus className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                <input
                  value={inlineTitle}
                  onChange={(e) => setInlineTitle(e.target.value)}
                  placeholder={t.quickAddTodayPlaceholder}
                  className="w-full bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
                />
              </form>
            </div>
          </div>
        </section>

        {/* Right Rail: Mini Calendar + Month Goals + Recent Ideas + Recent Activity */}
        <section className="space-y-5 lg:col-span-5">
          {/* Mini Calendar Widget (Week / Month Toggle) */}
          <div className="overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <Calendar className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <span className="font-editorial text-lg font-normal text-[var(--text-primary)]">
                  {calMode === "week"
                    ? locale === "zh"
                      ? "本周日程"
                      : "This Week"
                    : calMonthTitle}
                </span>
              </div>

              <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-0.5">
                {(
                  [
                    { id: "week", label: t.calWeekMode },
                    { id: "month", label: t.calMonthMode },
                  ] as const
                ).map((item) => {
                  const active = calMode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCalMode(item.id)}
                      className={`relative rounded px-2.5 py-0.5 text-[11px] font-medium transition ${
                        active
                          ? "text-[var(--text-primary)]"
                          : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="today-cal-mode-pill"
                          transition={{
                            type: "spring",
                            stiffness: 440,
                            damping: 34,
                          }}
                          className="absolute inset-0 rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] shadow-xs"
                        />
                      )}
                      <span className="relative z-10">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {calMode === "week" ? (
              <div>
                <div className="grid grid-cols-7 gap-1 border-b border-[var(--border-hairline)] px-2.5 py-2">
                  {weekDays.map((day) => {
                    const isToday = day.dateStr === todayStr;
                    const isSelected = selectedWeekDate === day.dateStr;
                    const dayItems = dayTasksMap[day.dateStr] ?? [];
                    const hasOpen = dayItems.some((x) => x.status !== "done");
                    const hasDone = dayItems.some((x) => x.status === "done");

                    return (
                      <button
                        key={day.dateStr}
                        type="button"
                        onClick={() =>
                          setSelectedWeekDate((prev) =>
                            prev === day.dateStr ? null : day.dateStr
                          )
                        }
                        className={`flex flex-col items-center gap-1 rounded-md py-1.5 transition ${
                          isSelected
                            ? "border border-[var(--border-strong)] bg-[var(--bg-hover)]"
                            : "border border-transparent hover:bg-[var(--bg-hover)]"
                        }`}
                      >
                        <span className="text-[10px] text-[var(--text-muted)]">
                          {day.weekday}
                        </span>
                        <span
                          className={`font-mono-meta flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium ${
                            isToday
                              ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)]"
                              : "text-[var(--text-primary)]"
                          }`}
                        >
                          {day.dayNum}
                        </span>
                        <span
                          className={`h-1 w-1 rounded-full ${
                            hasOpen
                              ? "bg-[var(--text-primary)]"
                              : hasDone
                                ? "bg-emerald-500"
                                : "bg-transparent"
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-3.5 py-1.5 text-[11px]">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-meta text-[var(--text-muted)]">
                      {selectedWeekDate
                        ? selectedWeekDate
                        : t.calWeekRemaining(weekOpenTodos.length)}
                    </span>
                    {selectedWeekDate && (
                      <button
                        type="button"
                        onClick={() => setSelectedWeekDate(null)}
                        className="text-[11px] font-medium text-[var(--text-primary)] underline-offset-2 hover:underline"
                      >
                        {t.calAllWeek}
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenScheduleDate(
                        selectedWeekDate || todayStr,
                        "day"
                      )
                    }
                    className="text-[11px] text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
                  >
                    {t.calFullSchedule}
                  </button>
                </div>

                <div className="divide-y divide-[var(--border-hairline)]">
                  {displayedWeekTodos.length === 0 ? (
                    <div className="py-5 text-center text-xs text-[var(--text-muted)]">
                      {t.calEmptyDay}
                    </div>
                  ) : (
                    displayedWeekTodos.slice(0, 6).map((item) => {
                      const done = item.status === "done";
                      const targetDate =
                        selectedWeekDate ||
                        getTodoScheduledDates(item).find((d) =>
                          weekDaySet.has(d)
                        ) ||
                        "";
                      const effTime = targetDate
                        ? getEffectiveTimeForDate(item, targetDate)
                        : item.dueTime;
                      const matchingSubs = targetDate
                        ? getSubtasksForDate(item, targetDate)
                        : [];
                      const wkKey = `wk-${item.id}`;
                      const isExp = expandedIds.has(wkKey);
                      const shownSubs = isExp ? item.subtasks : matchingSubs;

                      return (
                        <div
                          key={item.id}
                          className="px-3.5 py-2 text-xs transition hover:bg-[var(--bg-hover)]"
                        >
                          <div className="flex items-start gap-2.5">
                            <button
                              type="button"
                              onClick={() => onToggleTodoDone(item)}
                              className={`mt-[2px] flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border transition ${
                                done
                                  ? "border-emerald-600 bg-emerald-600 text-white"
                                  : "border-[var(--border-strong)] hover:border-[var(--text-primary)]"
                              }`}
                              aria-label="Toggle done"
                            >
                              {done && <Check className="h-2.5 w-2.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => onSelectTodo(item)}
                              className="flex min-w-0 flex-1 items-start gap-2 text-left"
                            >
                              {!selectedWeekDate && targetDate && (
                                <span className="font-mono-meta mt-[1px] shrink-0 text-[10px] text-[var(--text-muted)]">
                                  {targetDate.slice(5)}
                                </span>
                              )}
                              {effTime && (
                                <span className="font-mono-meta mt-[1px] shrink-0 text-[10px] text-[var(--text-muted)]">
                                  {effTime}
                                </span>
                              )}
                              <span
                                className={`min-w-0 flex-1 leading-snug font-medium break-words ${
                                  done
                                    ? "text-[var(--text-muted)] line-through"
                                    : "text-[var(--text-primary)]"
                                }`}
                              >
                                {item.title}
                              </span>
                            </button>
                            <SubtaskCountBadge
                              todo={item}
                              todayStr={todayStr}
                              expanded={isExp}
                              onToggleExpand={() => toggleExpand(wkKey)}
                            />
                            <EstimatedDurationBadge todo={item} locale={locale} />
                          </div>
                          {shownSubs.length > 0 && (
                            <InlineSubtasksPanel
                              todo={item}
                              subtasksToShow={shownSubs}
                              todayStr={todayStr}
                              hiddenCount={
                                isExp
                                  ? 0
                                  : item.subtasks.length - shownSubs.length
                              }
                              onExpandAll={() => toggleExpand(wkKey)}
                              onToggleSubtask={onToggleSubtask}
                              onSelectTodo={onSelectTodo}
                              className="ml-6"
                            />
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-3 py-1.5">
                  <button
                    type="button"
                    onClick={() => setCalMonth((m) => addMonths(m, -1))}
                    className="rounded p-1 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    aria-label="Previous month"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-mono-meta text-[11px] font-medium text-[var(--text-secondary)]">
                    {calMonth}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCalMonth((m) => addMonths(m, 1))}
                    className="rounded p-1 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    aria-label="Next month"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="border-b border-[var(--border-hairline)] px-2.5 py-2">
                  <div className="mb-1 grid grid-cols-7 text-center text-[10px] text-[var(--text-muted)]">
                    {copy.schedule.weekdaysShort.map((wd) => (
                      <div key={wd} className="py-0.5">
                        {wd}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-0.5">
                    {calMonthCells.map((cell, idx) => {
                      if (!cell) {
                        return <div key={`blank-${idx}`} className="h-8" />;
                      }
                      const isToday = cell.dateStr === todayStr;
                      const isSelected = cell.dateStr === selectedMonthDate;
                      const dayItems = dayTasksMap[cell.dateStr] ?? [];
                      const hasOpen = dayItems.some((x) => x.status !== "done");
                      const hasDone = dayItems.some((x) => x.status === "done");

                      return (
                        <button
                          key={cell.dateStr}
                          type="button"
                          onClick={() => setSelectedMonthDate(cell.dateStr)}
                          className={`flex h-8 flex-col items-center justify-center gap-0.5 rounded-md border transition ${
                            isSelected
                              ? "border-[var(--border-strong)] bg-[var(--bg-hover)]"
                              : "border-transparent hover:bg-[var(--bg-hover)]"
                          }`}
                        >
                          <span
                            className={`font-mono-meta flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${
                              isToday
                                ? "bg-[var(--btn-primary-bg)] font-semibold text-[var(--btn-primary-fg)]"
                                : "text-[var(--text-primary)]"
                            }`}
                          >
                            {cell.dayNum}
                          </span>
                          <span
                            className={`h-1 w-1 rounded-full ${
                              hasOpen
                                ? "bg-[var(--text-primary)]"
                                : hasDone
                                  ? "bg-emerald-500"
                                  : "bg-transparent"
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="divide-y divide-[var(--border-hairline)]">
                  <div className="flex items-center justify-between px-3.5 py-1.5 text-[11px]">
                    <span className="font-mono-meta text-[var(--text-muted)]">
                      {selectedMonthDate}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenScheduleDate(selectedMonthDate, "day")
                      }
                      className="text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
                    >
                      {t.openScheduleLink}
                    </button>
                  </div>
                  {(dayTasksMap[selectedMonthDate] ?? []).length === 0 ? (
                    <div className="py-4 text-center text-xs text-[var(--text-muted)]">
                      {t.calEmptyDay}
                    </div>
                  ) : (
                    (dayTasksMap[selectedMonthDate] ?? [])
                      .slice(0, 4)
                      .map((item) => {
                        const done = item.status === "done";
                        const effTime = getEffectiveTimeForDate(
                          item,
                          selectedMonthDate
                        );
                        const matchingSubs = getSubtasksForDate(
                          item,
                          selectedMonthDate
                        );
                        const moKey = `mo-${item.id}`;
                        const isExp = expandedIds.has(moKey);
                        const shownSubs = isExp ? item.subtasks : matchingSubs;

                        return (
                          <div
                            key={item.id}
                            className="px-3.5 py-2 text-xs transition hover:bg-[var(--bg-hover)]"
                          >
                            <div className="flex items-start gap-2.5">
                              <button
                                type="button"
                                onClick={() => onToggleTodoDone(item)}
                                className={`mt-[2px] flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border transition ${
                                  done
                                    ? "border-emerald-600 bg-emerald-600 text-white"
                                    : "border-[var(--border-strong)] hover:border-[var(--text-primary)]"
                                }`}
                                aria-label="Toggle done"
                              >
                                {done && <Check className="h-2.5 w-2.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => onSelectTodo(item)}
                                className="flex min-w-0 flex-1 items-start gap-2 text-left"
                              >
                                {effTime && (
                                  <span className="font-mono-meta mt-[1px] shrink-0 text-[10px] text-[var(--text-muted)]">
                                    {effTime}
                                  </span>
                                )}
                                <span
                                  className={`min-w-0 flex-1 leading-snug font-medium break-words ${
                                    done
                                      ? "text-[var(--text-muted)] line-through"
                                      : "text-[var(--text-primary)]"
                                  }`}
                                >
                                  {item.title}
                                </span>
                              </button>
                              <SubtaskCountBadge
                                todo={item}
                                todayStr={todayStr}
                                expanded={isExp}
                                onToggleExpand={() => toggleExpand(moKey)}
                              />
                              <EstimatedDurationBadge todo={item} locale={locale} />
                            </div>
                            {shownSubs.length > 0 && (
                              <InlineSubtasksPanel
                                todo={item}
                                subtasksToShow={shownSubs}
                                todayStr={todayStr}
                                hiddenCount={
                                  isExp
                                    ? 0
                                    : item.subtasks.length - shownSubs.length
                                }
                                onExpandAll={() => toggleExpand(moKey)}
                                onToggleSubtask={onToggleSubtask}
                                onSelectTodo={onSelectTodo}
                                className="ml-6"
                              />
                            )}
                          </div>
                        );
                      })
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-3.5 py-2 text-[11px]">
                  <span className="font-mono-meta text-[var(--text-muted)]">
                    {t.calMonthOpenSummary(monthOpenCount)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenScheduleDate(`${calMonth}-01`, "month")
                    }
                    className="font-medium text-[var(--text-primary)] transition hover:underline"
                  >
                    {t.calFullSchedule}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Month Goals */}
          {monthGoals.length > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {t.monthGoalsHeading} ·{" "}
                  <span className="font-mono-meta">{monthKey}</span>
                </h2>
                <button
                  onClick={() => onNavigate("schedule")}
                  className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  {t.openScheduleLink}
                </button>
              </div>

              <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
                {monthGoals.slice(0, 4).map((g) => {
                  const done = g.status === "done";
                  return (
                    <div
                      key={g.id}
                      className="flex items-start gap-2.5 px-3.5 py-2.5 text-xs"
                    >
                      <button
                        onClick={() => onToggleTodoDone(g)}
                        className={`mt-[2px] flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                          done
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-[var(--border-strong)]"
                        }`}
                      >
                        {done && <Check className="h-2.5 w-2.5" />}
                      </button>
                      <button
                        onClick={() => onSelectTodo(g)}
                        className={`min-w-0 flex-1 text-left leading-snug font-medium break-words ${
                          done
                            ? "text-[var(--text-muted)] line-through"
                            : "text-[var(--text-primary)]"
                        }`}
                      >
                        {g.title}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Latest Ideas */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {t.latestIdeas}
              </h2>
              <button
                onClick={() => onNavigate("inbox")}
                className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                {t.inboxLink}
              </button>
            </div>

            <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
              {inboxIdeas.length === 0 ? (
                <div className="py-6 text-center text-xs text-[var(--text-muted)]">
                  {t.inboxEmpty}
                </div>
              ) : (
                inboxIdeas.slice(0, 4).map((idea) => (
                  <div
                    key={idea.id}
                    onClick={() => onSelectIdea(idea)}
                    className="flex cursor-pointer items-start justify-between gap-3 px-3.5 py-2.5 transition hover:bg-[var(--bg-hover)]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] leading-snug font-medium break-words text-[var(--text-primary)]">
                        {idea.title}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2">
                        <SourceBadge source={idea.source} />
                        <span className="font-mono-meta text-[10px] text-[var(--text-muted)]">
                          {formatRelativeTime(idea.updatedAt, locale)}
                        </span>
                      </div>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onPromoteIdea(idea.id);
                      }}
                      className="btn-secondary shrink-0 rounded-md px-2 py-1 text-[11px] font-medium"
                    >
                      {t.promoteBtn}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Activity Feed */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {t.collabFeed}
              </h2>
              <button
                onClick={() => onNavigate("activity")}
                className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                {t.allActivityLink}
              </button>
            </div>

            <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
              {activity.slice(0, 5).map((item) => (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-3 px-3.5 py-2 text-xs"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-1.5">
                    <span
                      className={`shrink-0 font-medium ${
                        isAgentSource(item.actor)
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-[var(--text-secondary)]"
                      }`}
                    >
                      {item.actor === "user" ? copy.activity.me : item.actor}
                    </span>
                    <span className="min-w-0 flex-1 leading-snug break-words text-[var(--text-primary)]">
                      {item.entityTitle}
                    </span>
                  </div>
                  <span className="font-mono-meta shrink-0 text-[10px] text-[var(--text-muted)]">
                    {formatRelativeTime(item.createdAt, locale)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
