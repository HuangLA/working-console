"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  X,
} from "lucide-react";
import type { CopyBundle } from "@/lib/i18n";
import {
  getEffectiveTimeForDate,
  getOverdueSubtasks,
  getSubtasksForDate,
  getTodoScheduledDates,
  isTodoOverdue,
  isTodoScheduledOnDate,
} from "@/lib/subtask-schedule";
import {
  addDays,
  addMonths,
  formatDateKey,
  getLocalTodayStr,
  parseDateKey,
} from "@/lib/utils";
import type {
  Locale,
  ProjectDTO,
  Subtask,
  TodoDTO,
  TodoPeriodType,
  TodoPriority,
} from "@/types/console";
import { SourceBadge } from "../ui/badges";
import { EstimatedDurationBadge } from "../ui/duration-badge";
import { MonthCalendarPicker, YearCalendarPicker } from "../ui/period-picker";
import { InlineSubtasksPanel, SubtaskCountBadge } from "../ui/subtask-badge";

interface ScheduleViewProps {
  copy: CopyBundle;
  locale: Locale;
  todos: TodoDTO[];
  projects: ProjectDTO[];
  initialMode?: "day" | "month" | "year";
  initialDate?: string;
  jumpSeq?: number;
  onSelectTodo: (todo: TodoDTO) => void;
  onToggleTodoDone: (todo: TodoDTO) => Promise<void>;
  onToggleSubtask: (todo: TodoDTO, subId: string) => Promise<void>;
  onUpdateTodo: (
    id: string,
    patch: Partial<{
      dueDate: string | null;
      dueTime: string | null;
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
}

export function ScheduleView({
  copy,
  locale,
  todos,
  projects,
  initialMode,
  initialDate,
  jumpSeq,
  onSelectTodo,
  onToggleTodoDone,
  onToggleSubtask,
  onUpdateTodo,
  onCreateTodo,
}: ScheduleViewProps) {
  const todayStr = getLocalTodayStr();
  const [mode, setMode] = useState<"day" | "month" | "year">(
    initialMode ?? "month"
  );
  const [selectedDate, setSelectedDate] = useState<string>(
    initialDate ?? todayStr
  );
  const [selectedMonth, setSelectedMonth] = useState<string>(
    (initialDate ?? todayStr).slice(0, 7)
  );
  const [selectedYear, setSelectedYear] = useState<number>(
    Number((initialDate ?? todayStr).slice(0, 4))
  );

  useEffect(() => {
    if (!jumpSeq) return;
    if (initialMode) setMode(initialMode);
    if (initialDate) {
      setSelectedDate(initialDate);
      setSelectedMonth(initialDate.slice(0, 7));
      setSelectedYear(Number(initialDate.slice(0, 4)));
    }
  }, [jumpSeq, initialMode, initialDate]);

  // Inline quick-add states
  const [dayQuickTitle, setDayQuickTitle] = useState("");
  const [dayQuickTime, setDayQuickTime] = useState("");
  const [monthGoalTitle, setMonthGoalTitle] = useState("");
  const [yearGoalTitle, setYearGoalTitle] = useState("");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  function toggleExpand(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const t = copy.schedule;
  const isZh = locale === "zh";
  const projectMap = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects]
  );

  const dayTodosMap = useMemo(() => {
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
    for (const k of Object.keys(map)) {
      map[k]!.sort((a, b) => {
        const ta = getEffectiveTimeForDate(a, k);
        const tb = getEffectiveTimeForDate(b, k);
        if (ta && tb) return ta.localeCompare(tb);
        if (ta) return -1;
        if (tb) return 1;
        return b.updatedAt - a.updatedAt;
      });
    }
    return map;
  }, [todos]);

  const overdueTodos = useMemo(
    () => todos.filter((item) => isTodoOverdue(item, todayStr)),
    [todos, todayStr]
  );

  const currentDayTodos = useMemo(() => {
    const scheduled = dayTodosMap[selectedDate] || [];
    if (selectedDate !== todayStr) return scheduled;
    const untimedToday = todos.filter(
      (item) =>
        item.periodType === "day" &&
        item.isToday &&
        !item.dueDate &&
        !scheduled.some((s) => s.id === item.id) &&
        !isTodoScheduledOnDate(item, selectedDate)
    );
    return [...scheduled, ...untimedToday];
  }, [dayTodosMap, selectedDate, todayStr, todos]);

  const timedDayTodos = currentDayTodos.filter((item) =>
    Boolean(getEffectiveTimeForDate(item, selectedDate))
  );
  const untimedDayTodos = currentDayTodos.filter(
    (item) => !getEffectiveTimeForDate(item, selectedDate)
  );

  const activeMonthKey =
    mode === "day" ? selectedDate.slice(0, 7) : selectedMonth;
  const activeYearKey =
    mode === "day"
      ? selectedDate.slice(0, 4)
      : mode === "month"
        ? selectedMonth.slice(0, 4)
        : String(selectedYear);

  const monthGoals = useMemo(
    () =>
      todos.filter(
        (item) =>
          item.periodType === "month" && item.periodKey === activeMonthKey
      ),
    [todos, activeMonthKey]
  );

  const yearGoals = useMemo(
    () =>
      todos.filter(
        (item) =>
          item.periodType === "year" && item.periodKey === activeYearKey
      ),
    [todos, activeYearKey]
  );

  // Week strip (Mon -> Sun) around selectedDate
  const weekDays = useMemo(() => {
    const d = parseDateKey(selectedDate);
    const dow = (d.getDay() + 6) % 7; // Mon=0..Sun=6
    const monday = addDays(selectedDate, -dow);
    return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  }, [selectedDate]);

  // Month grid cells (6 weeks x 7 days starting Monday)
  const monthCells = useMemo(() => {
    const [y, m] = selectedMonth.split("-").map(Number);
    const firstOfMonth = new Date(y, m - 1, 1);
    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    const daysInMonth = new Date(y, m, 0).getDate();
    const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

    const cells: Array<{
      dateStr: string;
      dayNum: number;
      inCurrentMonth: boolean;
    }> = [];
    const gridStart = new Date(y, m - 1, 1 - startOffset);
    for (let i = 0; i < totalCells; i++) {
      const cellDate = new Date(
        gridStart.getFullYear(),
        gridStart.getMonth(),
        gridStart.getDate() + i
      );
      cells.push({
        dateStr: formatDateKey(cellDate),
        dayNum: cellDate.getDate(),
        inCurrentMonth: cellDate.getMonth() === m - 1,
      });
    }
    return cells;
  }, [selectedMonth]);

  function handleStep(delta: number) {
    if (mode === "day") {
      const next = addDays(selectedDate, delta);
      setSelectedDate(next);
      setSelectedMonth(next.slice(0, 7));
      setSelectedYear(Number(next.slice(0, 4)));
    } else if (mode === "month") {
      const nextMonth = addMonths(selectedMonth, delta);
      setSelectedMonth(nextMonth);
      setSelectedYear(Number(nextMonth.slice(0, 4)));
      setSelectedDate(`${nextMonth}-01`);
    } else {
      setSelectedYear((y) => y + delta);
    }
  }

  function handleGoToday() {
    setSelectedDate(todayStr);
    setSelectedMonth(todayStr.slice(0, 7));
    setSelectedYear(Number(todayStr.slice(0, 4)));
  }

  async function handleQuickAddForDate(e: React.FormEvent, targetDate: string) {
    e.preventDefault();
    if (!dayQuickTitle.trim()) return;
    await onCreateTodo({
      title: dayQuickTitle.trim(),
      description: "",
      priority: "medium",
      projectId: null,
      dueDate: targetDate,
      dueTime: dayQuickTime || null,
      periodType: "day",
      periodKey: targetDate,
      isToday: targetDate === todayStr,
      tags: [],
    });
    setDayQuickTitle("");
    setDayQuickTime("");
  }

  async function handleAddMonthGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!monthGoalTitle.trim()) return;
    await onCreateTodo({
      title: monthGoalTitle.trim(),
      description: "",
      priority: "high",
      projectId: null,
      dueDate: null,
      dueTime: null,
      periodType: "month",
      periodKey: activeMonthKey,
      isToday: false,
      tags: ["goal"],
    });
    setMonthGoalTitle("");
  }

  async function handleAddYearGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!yearGoalTitle.trim()) return;
    await onCreateTodo({
      title: yearGoalTitle.trim(),
      description: "",
      priority: "high",
      projectId: null,
      dueDate: null,
      dueTime: null,
      periodType: "year",
      periodKey: activeYearKey,
      isToday: false,
      tags: ["annual"],
    });
    setYearGoalTitle("");
  }

  const headingLabel = useMemo(() => {
    if (mode === "day") {
      const d = parseDateKey(selectedDate);
      return d.toLocaleDateString(isZh ? "zh-CN" : "en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
        weekday: "short",
      });
    }
    if (mode === "month") {
      const [y, m] = selectedMonth.split("-").map(Number);
      return new Date(y, m - 1, 1).toLocaleDateString(
        isZh ? "zh-CN" : "en-US",
        {
          year: "numeric",
          month: "long",
        }
      );
    }
    return isZh ? `${selectedYear} 年` : `${selectedYear}`;
  }, [mode, selectedDate, selectedMonth, selectedYear, isZh]);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono-meta text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            {t.title}
          </p>
          <h1 className="font-editorial mt-0.5 text-3xl font-normal text-[var(--text-primary)]">
            {headingLabel}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Direct Year / Month / Day Calendar Pickers */}
          {mode === "year" && (
            <YearCalendarPicker
              mode="popover"
              align="right"
              locale={locale}
              value={selectedYear}
              onChange={setSelectedYear}
              ariaLabel={t.yearMode}
            />
          )}

          {mode === "month" && (
            <MonthCalendarPicker
              mode="popover"
              align="right"
              locale={locale}
              value={selectedMonth}
              onChange={setSelectedMonth}
              ariaLabel={t.monthMode}
            />
          )}

          {mode === "day" && (
            <input
              type="date"
              aria-label={t.dayMode}
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              className="font-mono-meta rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
            />
          )}

          {/* Date Stepper */}
          <div className="inline-flex items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
            <button
              onClick={() => handleStep(-1)}
              className="p-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              aria-label="Previous"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={handleGoToday}
              className="border-x border-[var(--border-hairline)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
            >
              {t.goToday}
            </button>
            <button
              onClick={() => handleStep(1)}
              className="p-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              aria-label="Next"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Day / Month / Year Segmented Toggle */}
          <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-0.5">
            {(
              [
                { id: "day", label: t.dayMode },
                { id: "month", label: t.monthMode },
                { id: "year", label: t.yearMode },
              ] as const
            ).map((item) => {
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setMode(item.id)}
                  className={`relative rounded-md px-3 py-1 text-xs font-medium transition ${
                    active
                      ? "text-[var(--text-primary)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="schedule-granularity-pill"
                      transition={{
                        type: "spring",
                        stiffness: 440,
                        damping: 34,
                      }}
                      className="absolute inset-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Mode Content */}
      <AnimatePresence mode="wait" initial={false}>
        {mode === "day" && (
          <motion.div
            key="schedule-day"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-5"
          >
            {/* 7-day Week Strip */}
            <div className="grid grid-cols-7 divide-x divide-[var(--border-hairline)] overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
              {weekDays.map((dateStr, idx) => {
                const isSelected = dateStr === selectedDate;
                const isToday = dateStr === todayStr;
                const count = (dayTodosMap[dateStr] || []).filter(
                  (x) => x.status !== "done"
                ).length;
                const dayNum = Number(dateStr.slice(8, 10));

                return (
                  <button
                    key={dateStr}
                    onClick={() => {
                      setSelectedDate(dateStr);
                      setSelectedMonth(dateStr.slice(0, 7));
                    }}
                    className={`flex flex-col items-center gap-1 py-2.5 transition ${
                      isSelected
                        ? "bg-[var(--bg-active)]"
                        : "hover:bg-[var(--bg-hover)]"
                    }`}
                  >
                    <span className="text-[10px] font-medium text-[var(--text-muted)]">
                      {t.weekdaysShort[idx]}
                    </span>
                    <span
                      className={`font-mono-meta flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium ${
                        isToday
                          ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)]"
                          : isSelected
                            ? "font-semibold text-[var(--text-primary)]"
                            : "text-[var(--text-secondary)]"
                      }`}
                    >
                      {dayNum}
                    </span>
                    <span className="h-1.5">
                      {count > 0 && (
                        <span className="block h-1 w-1 rounded-full bg-blue-500" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Main Day Column */}
              <div className="space-y-5 lg:col-span-8">
                {/* Overdue */}
                {selectedDate === todayStr && overdueTodos.length > 0 && (
                  <div className="overflow-hidden rounded-lg border border-rose-500/25 bg-rose-500/[0.03]">
                    <div className="flex items-center justify-between border-b border-rose-500/15 px-3.5 py-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                        <AlertCircle className="h-3.5 w-3.5" />
                        {t.overdueTitle} ({overdueTodos.length})
                      </span>
                    </div>
                    <div className="divide-y divide-rose-500/10">
                      {overdueTodos.map((item) => {
                        const parentOverdue =
                          item.periodType === "day" &&
                          item.dueDate !== null &&
                          item.dueDate < todayStr;
                        const overdueSubs = getOverdueSubtasks(item, todayStr);
                        const odKey = `sched-od-${item.id}`;
                        const isOdExp = expandedIds.has(odKey);

                        return (
                          <div key={item.id} className="px-3.5 py-2.5 text-xs">
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                                <button
                                  onClick={() => onToggleTodoDone(item)}
                                  className="mt-[2px] flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-rose-400/60 hover:border-rose-500"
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
                                    expanded={isOdExp}
                                    onToggleExpand={() => toggleExpand(odKey)}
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
                                className="shrink-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                              >
                                {t.moveToToday}
                              </button>
                            </div>
                            {(isOdExp
                              ? item.subtasks.length > 0
                              : overdueSubs.length > 0) && (
                              <InlineSubtasksPanel
                                todo={item}
                                subtasksToShow={
                                  isOdExp ? item.subtasks : overdueSubs
                                }
                                todayStr={todayStr}
                                hiddenCount={
                                  isOdExp
                                    ? 0
                                    : item.subtasks.length - overdueSubs.length
                                }
                                onExpandAll={() => toggleExpand(odKey)}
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

                {/* Inline Add to Selected Date */}
                <form
                  onSubmit={(e) => handleQuickAddForDate(e, selectedDate)}
                  className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-1.5 pl-3 focus-within:border-[var(--border-strong)]"
                >
                  <CalendarPlus className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                  <input
                    value={dayQuickTitle}
                    onChange={(e) => setDayQuickTitle(e.target.value)}
                    placeholder={t.addForDatePlaceholder}
                    className="min-w-[160px] flex-1 bg-transparent py-1 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
                  />
                  <div className="flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-2 py-1 text-[11px] text-[var(--text-muted)]">
                    <Clock className="h-3 w-3 shrink-0" />
                    <input
                      type="time"
                      value={dayQuickTime}
                      onChange={(e) => setDayQuickTime(e.target.value)}
                      className="font-mono-meta bg-transparent text-[11px] text-[var(--text-primary)] outline-none"
                    />
                    {dayQuickTime && (
                      <button
                        type="button"
                        onClick={() => setDayQuickTime("")}
                        aria-label={isZh ? "清除时间" : "Clear time"}
                        className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={!dayQuickTitle.trim()}
                    className="btn-primary rounded-md px-3 py-1 text-xs font-medium disabled:opacity-40"
                  >
                    {t.addBtn}
                  </button>
                </form>

                {/* Timed & All-Day Flat Rows */}
                {currentDayTodos.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[var(--border-hairline)] py-12 text-center text-xs text-[var(--text-muted)]">
                    {t.emptyDay}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {timedDayTodos.length > 0 && (
                      <div>
                        <div className="mb-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                          {t.timedTitle}
                        </div>
                        <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
                          {timedDayTodos.map((todo) => (
                            <ScheduleRow
                              key={todo.id}
                              locale={locale}
                              todo={todo}
                              dateStr={selectedDate}
                              todayStr={todayStr}
                              effectiveTime={getEffectiveTimeForDate(
                                todo,
                                selectedDate
                              )}
                              expanded={expandedIds.has(`day-${todo.id}`)}
                              onToggleExpand={() =>
                                toggleExpand(`day-${todo.id}`)
                              }
                              project={
                                todo.projectId
                                  ? projectMap.get(todo.projectId)
                                  : undefined
                              }
                              onSelect={() => onSelectTodo(todo)}
                              onToggle={() => onToggleTodoDone(todo)}
                              onToggleSubtask={onToggleSubtask}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    {untimedDayTodos.length > 0 && (
                      <div>
                        <div className="mb-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                          {t.allDayTitle}
                        </div>
                        <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
                          {untimedDayTodos.map((todo) => (
                            <ScheduleRow
                              key={todo.id}
                              locale={locale}
                              todo={todo}
                              dateStr={selectedDate}
                              todayStr={todayStr}
                              effectiveTime={null}
                              expanded={expandedIds.has(`day-${todo.id}`)}
                              onToggleExpand={() =>
                                toggleExpand(`day-${todo.id}`)
                              }
                              project={
                                todo.projectId
                                  ? projectMap.get(todo.projectId)
                                  : undefined
                              }
                              onSelect={() => onSelectTodo(todo)}
                              onToggle={() => onToggleTodoDone(todo)}
                              onToggleSubtask={onToggleSubtask}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right Context Rail: Month & Year Goals */}
              <div className="space-y-4 lg:col-span-4">
                <GoalCard
                  locale={locale}
                  title={`${t.monthGoalsTitle} · ${activeMonthKey}`}
                  goals={monthGoals}
                  emptyText={t.emptyGoals}
                  onSelectTodo={onSelectTodo}
                  onToggleTodoDone={onToggleTodoDone}
                  onOpenHorizon={() => setMode("month")}
                  openLabel={t.monthMode}
                />
                <GoalCard
                  locale={locale}
                  title={`${t.yearGoalsTitle} · ${activeYearKey}`}
                  goals={yearGoals}
                  emptyText={t.emptyGoals}
                  onSelectTodo={onSelectTodo}
                  onToggleTodoDone={onToggleTodoDone}
                  onOpenHorizon={() => setMode("year")}
                  openLabel={t.yearMode}
                />
              </div>
            </div>
          </motion.div>
        )}

        {mode === "month" && (
          <motion.div
            key="schedule-month"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-5"
          >
            {/* Monthly Goals Strip */}
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
              <div className="flex flex-col gap-2 border-b border-[var(--border-hairline)] px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {t.monthGoalsTitle} ·{" "}
                  <span className="font-mono-meta">{selectedMonth}</span>
                </span>
                <form
                  onSubmit={handleAddMonthGoal}
                  className="flex items-center gap-2 sm:w-80"
                >
                  <input
                    value={monthGoalTitle}
                    onChange={(e) => setMonthGoalTitle(e.target.value)}
                    placeholder={t.addMonthGoalPlaceholder}
                    className="flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-2.5 py-1 text-xs outline-none focus:border-[var(--border-strong)]"
                  />
                  <button
                    type="submit"
                    disabled={!monthGoalTitle.trim()}
                    className="btn-primary rounded-md px-2.5 py-1 text-[11px] font-medium disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>
              {monthGoals.length === 0 ? (
                <div className="px-4 py-3 text-xs text-[var(--text-muted)]">
                  {t.emptyGoals}
                </div>
              ) : (
                <div className="divide-y divide-[var(--border-hairline)]">
                  {monthGoals.map((goal) => (
                    <ScheduleRow
                      key={goal.id}
                      locale={locale}
                      todo={goal}
                      todayStr={todayStr}
                      expanded={expandedIds.has(`mg-${goal.id}`)}
                      onToggleExpand={() => toggleExpand(`mg-${goal.id}`)}
                      project={
                        goal.projectId
                          ? projectMap.get(goal.projectId)
                          : undefined
                      }
                      onSelect={() => onSelectTodo(goal)}
                      onToggle={() => onToggleTodoDone(goal)}
                      onToggleSubtask={onToggleSubtask}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Calendar Grid + Selected Day Panel */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] lg:col-span-8">
                {/* Weekday Header */}
                <div className="grid grid-cols-7 divide-x divide-[var(--border-hairline)] border-b border-[var(--border-hairline)] bg-[var(--bg-sidebar)]">
                  {t.weekdaysShort.map((w) => (
                    <div
                      key={w}
                      className="py-2 text-center text-[11px] font-medium text-[var(--text-muted)]"
                    >
                      {w}
                    </div>
                  ))}
                </div>

                {/* Days Grid */}
                <div className="grid grid-cols-7 divide-x divide-y divide-[var(--border-hairline)]">
                  {monthCells.map((cell) => {
                    const dayItems = dayTodosMap[cell.dateStr] || [];
                    const isSelected = cell.dateStr === selectedDate;
                    const isToday = cell.dateStr === todayStr;

                    return (
                      <button
                        key={cell.dateStr}
                        type="button"
                        onClick={() => setSelectedDate(cell.dateStr)}
                        className={`flex min-h-[54px] flex-col items-start p-1.5 text-left transition md:min-h-[96px] md:p-2 ${
                          isSelected
                            ? "bg-[var(--bg-active)]"
                            : "hover:bg-[var(--bg-hover)]"
                        } ${!cell.inCurrentMonth ? "opacity-40" : ""}`}
                      >
                        <div className="mb-1 flex w-full items-center justify-between">
                          <span
                            className={`font-mono-meta flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-medium ${
                              isToday
                                ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)]"
                                : "text-[var(--text-secondary)]"
                            }`}
                          >
                            {cell.dayNum}
                          </span>
                          {dayItems.length > 0 && (
                            <span className="font-mono-meta text-[10px] text-[var(--text-muted)] md:hidden">
                              {dayItems.length}
                            </span>
                          )}
                        </div>

                        {/* Mobile dots */}
                        {dayItems.length > 0 && (
                          <div className="mt-0.5 flex flex-wrap gap-1 md:hidden">
                            {dayItems.slice(0, 3).map((it) => (
                              <span
                                key={it.id}
                                className={`h-1.5 w-1.5 rounded-full ${
                                  it.status === "done"
                                    ? "bg-emerald-500/60"
                                    : "bg-zinc-700 dark:bg-zinc-300"
                                }`}
                              />
                            ))}
                          </div>
                        )}

                        {/* Desktop Cron-style 2px left-accent strips */}
                        <div className="hidden w-full space-y-1 md:block">
                          {dayItems.slice(0, 3).map((it) => {
                            const proj = it.projectId
                              ? projectMap.get(it.projectId)
                              : undefined;
                            const barColor =
                              it.status === "done"
                                ? "#10b981"
                                : proj?.color || "#3b82f6";
                            const effTime = getEffectiveTimeForDate(
                              it,
                              cell.dateStr
                            );
                            return (
                              <div
                                key={it.id}
                                className={`flex items-center gap-1 truncate rounded bg-[var(--bg-sidebar)] px-1.5 py-0.5 text-[10px] leading-tight border-l-2 ${
                                  it.status === "done"
                                    ? "text-[var(--text-muted)] line-through"
                                    : "text-[var(--text-primary)]"
                                }`}
                                style={{ borderLeftColor: barColor }}
                              >
                                {effTime && (
                                  <span className="font-mono-meta shrink-0 text-[9px] text-[var(--text-muted)]">
                                    {effTime}
                                  </span>
                                )}
                                <span className="truncate">{it.title}</span>
                              </div>
                            );
                          })}
                          {dayItems.length > 3 && (
                            <div className="font-mono-meta px-1 text-[10px] text-[var(--text-muted)]">
                              +{dayItems.length - 3}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Selected Day Agenda Side Panel */}
              <div className="flex flex-col rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] lg:col-span-4">
                <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-3">
                  <div>
                    <div className="text-[11px] font-medium text-[var(--text-muted)]">
                      {t.selectedDayAgenda}
                    </div>
                    <div className="font-mono-meta text-sm font-medium text-[var(--text-primary)]">
                      {selectedDate}
                    </div>
                  </div>
                  <button
                    onClick={() => setMode("day")}
                    className="btn-secondary rounded-md px-2.5 py-1 text-[11px] font-medium"
                  >
                    {t.dayMode} →
                  </button>
                </div>

                <form
                  onSubmit={(e) => handleQuickAddForDate(e, selectedDate)}
                  className="flex items-center gap-1.5 border-b border-[var(--border-hairline)] px-3 py-2"
                >
                  <input
                    value={dayQuickTitle}
                    onChange={(e) => setDayQuickTitle(e.target.value)}
                    placeholder={t.addForDatePlaceholder}
                    className="min-w-0 flex-1 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
                  />
                  <div className="flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-1.5 py-0.5">
                    <input
                      type="time"
                      value={dayQuickTime}
                      onChange={(e) => setDayQuickTime(e.target.value)}
                      className="font-mono-meta w-16 bg-transparent text-[10px] outline-none"
                    />
                    {dayQuickTime && (
                      <button
                        type="button"
                        onClick={() => setDayQuickTime("")}
                        aria-label={isZh ? "清除时间" : "Clear time"}
                        className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={!dayQuickTitle.trim()}
                    className="btn-primary rounded px-2 py-1 text-[11px] font-medium disabled:opacity-40"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </form>

                <div className="flex-1 divide-y divide-[var(--border-hairline)]">
                  {currentDayTodos.length === 0 ? (
                    <div className="px-4 py-10 text-center text-xs text-[var(--text-muted)]">
                      {t.emptyDay}
                    </div>
                  ) : (
                    currentDayTodos.map((item) => (
                      <ScheduleRow
                        key={item.id}
                        locale={locale}
                        todo={item}
                        dateStr={selectedDate}
                        todayStr={todayStr}
                        effectiveTime={getEffectiveTimeForDate(
                          item,
                          selectedDate
                        )}
                        expanded={expandedIds.has(`sm-${item.id}`)}
                        onToggleExpand={() => toggleExpand(`sm-${item.id}`)}
                        project={
                          item.projectId
                            ? projectMap.get(item.projectId)
                            : undefined
                        }
                        onSelect={() => onSelectTodo(item)}
                        onToggle={() => onToggleTodoDone(item)}
                        onToggleSubtask={onToggleSubtask}
                      />
                    ))
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {mode === "year" && (
          <motion.div
            key="schedule-year"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-5"
          >
            {/* Yearly Goals */}
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
              <div className="flex flex-col gap-2 border-b border-[var(--border-hairline)] px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {t.yearGoalsTitle} ·{" "}
                  <span className="font-mono-meta">{selectedYear}</span>
                </span>
                <form
                  onSubmit={handleAddYearGoal}
                  className="flex items-center gap-2 sm:w-80"
                >
                  <input
                    value={yearGoalTitle}
                    onChange={(e) => setYearGoalTitle(e.target.value)}
                    placeholder={t.addYearGoalPlaceholder}
                    className="flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-2.5 py-1 text-xs outline-none focus:border-[var(--border-strong)]"
                  />
                  <button
                    type="submit"
                    disabled={!yearGoalTitle.trim()}
                    className="btn-primary rounded-md px-2.5 py-1 text-[11px] font-medium disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>
              {yearGoals.length === 0 ? (
                <div className="px-4 py-3 text-xs text-[var(--text-muted)]">
                  {t.emptyGoals}
                </div>
              ) : (
                <div className="divide-y divide-[var(--border-hairline)]">
                  {yearGoals.map((goal) => (
                    <ScheduleRow
                      key={goal.id}
                      locale={locale}
                      todo={goal}
                      todayStr={todayStr}
                      expanded={expandedIds.has(`yg-${goal.id}`)}
                      onToggleExpand={() => toggleExpand(`yg-${goal.id}`)}
                      project={
                        goal.projectId
                          ? projectMap.get(goal.projectId)
                          : undefined
                      }
                      onSelect={() => onSelectTodo(goal)}
                      onToggle={() => onToggleTodoDone(goal)}
                      onToggleSubtask={onToggleSubtask}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs text-[var(--text-muted)]">
                {t.yearHeatmapHint}
              </span>
            </div>

            {/* 12-Month Matrix & Daily Heatmaps (Contributions Graph style) */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 12 }, (_, idx) => {
                const mNum = idx + 1;
                const mKey = `${selectedYear}-${String(mNum).padStart(2, "0")}`;
                const daysInM = new Date(selectedYear, mNum, 0).getDate();
                const firstOffset =
                  (new Date(selectedYear, idx, 1).getDay() + 6) % 7;

                let totalTasks = 0;
                let doneTasks = 0;
                const dayCells = Array.from({ length: daysInM }, (_, dIdx) => {
                  const dStr = `${mKey}-${String(dIdx + 1).padStart(2, "0")}`;
                  const items = dayTodosMap[dStr] || [];
                  totalTasks += items.length;
                  doneTasks += items.filter((i) => {
                    if (i.status === "done") return true;
                    const dateSubs = getSubtasksForDate(i, dStr);
                    return (
                      i.dueDate !== dStr &&
                      dateSubs.length > 0 &&
                      dateSubs.every((s) => s.done)
                    );
                  }).length;
                  return { dStr, count: items.length };
                });

                const mGoalsCount = todos.filter(
                  (it) => it.periodType === "month" && it.periodKey === mKey
                ).length;

                const monthName = new Date(
                  selectedYear,
                  idx,
                  1
                ).toLocaleDateString(isZh ? "zh-CN" : "en-US", {
                  month: "long",
                });

                return (
                  <button
                    key={mKey}
                    type="button"
                    onClick={() => {
                      setSelectedMonth(mKey);
                      setSelectedDate(`${mKey}-01`);
                      setMode("month");
                    }}
                    className="group flex flex-col justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3.5 text-left transition hover:border-[var(--border-strong)]"
                  >
                    <div className="mb-2.5 flex items-baseline justify-between">
                      <span className="font-editorial text-lg text-[var(--text-primary)]">
                        {monthName}
                      </span>
                      <span className="font-mono-meta text-[11px] text-[var(--text-muted)]">
                        {t.tasksCount(doneTasks, totalTasks)}
                      </span>
                    </div>

                    {/* 7-column heatmap dot grid */}
                    <div className="grid grid-cols-7 gap-1">
                      {Array.from({ length: firstOffset }).map((_, padIdx) => (
                        <span key={`pad-${padIdx}`} className="h-3" />
                      ))}
                      {dayCells.map((dc) => {
                        const isTodayCell = dc.dStr === todayStr;
                        const levelClass =
                          dc.count === 0
                            ? "bg-[var(--bg-subtle)]"
                            : dc.count === 1
                              ? "bg-zinc-400/60 dark:bg-zinc-500"
                              : dc.count === 2
                                ? "bg-zinc-600 dark:bg-zinc-300"
                                : "bg-zinc-900 dark:bg-white";
                        return (
                          <span
                            key={dc.dStr}
                            title={`${dc.dStr}: ${dc.count}`}
                            className={`h-3 w-full rounded-[3px] ${levelClass} ${
                              isTodayCell
                                ? "ring-1 ring-blue-500 ring-offset-1 ring-offset-[var(--bg-elevated)]"
                                : ""
                            }`}
                          />
                        );
                      })}
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-[var(--border-hairline)] pt-2 text-[11px] text-[var(--text-muted)]">
                      <span className="font-mono-meta">
                        {t.goalsCount(mGoalsCount)}
                      </span>
                      <span className="inline-flex items-center gap-0.5 group-hover:text-[var(--text-primary)]">
                        {t.drillToMonth}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ScheduleRow({
  locale,
  todo,
  dateStr,
  todayStr,
  effectiveTime,
  expanded = false,
  onToggleExpand,
  project,
  onSelect,
  onToggle,
  onToggleSubtask,
}: {
  locale: Locale;
  todo: TodoDTO;
  dateStr?: string;
  todayStr: string;
  effectiveTime?: string | null;
  expanded?: boolean;
  onToggleExpand?: () => void;
  project?: ProjectDTO;
  onSelect: () => void;
  onToggle: () => void;
  onToggleSubtask: (todo: TodoDTO, subId: string) => Promise<void>;
}) {
  const isDone = todo.status === "done";
  const displayTime =
    effectiveTime !== undefined ? effectiveTime : todo.dueTime;
  const dateSubs = dateStr ? getSubtasksForDate(todo, dateStr) : [];
  const shownSubs = expanded ? todo.subtasks : dateSubs;

  return (
    <div className="px-3.5 py-2.5 transition hover:bg-[var(--bg-hover)]">
      <div className="flex items-start gap-3">
        {displayTime && (
          <span className="font-mono-meta mt-[2px] w-11 shrink-0 text-[11px] text-[var(--text-muted)]">
            {displayTime}
          </span>
        )}
        <button
          type="button"
          onClick={onToggle}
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
          type="button"
          onClick={onSelect}
          className={`min-w-0 flex-1 text-left text-[13px] leading-snug font-medium break-words ${
            isDone
              ? "text-[var(--text-muted)] line-through"
              : "text-[var(--text-primary)]"
          }`}
        >
          {todo.title}
        </button>
        <div className="flex shrink-0 items-center gap-2 pt-[1px]">
          <SubtaskCountBadge
            todo={todo}
            todayStr={todayStr}
            expanded={expanded}
            onToggleExpand={onToggleExpand}
          />
          <EstimatedDurationBadge todo={todo} locale={locale} />
          <SourceBadge source={todo.source} />
          {project && (
            <span className="hidden items-center gap-1.5 text-[11px] text-[var(--text-muted)] sm:inline-flex">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: project.color }}
              />
              {project.name}
            </span>
          )}
          {todo.progress > 0 && todo.progress < 100 && (
            <span className="font-mono-meta text-[11px] text-[var(--text-muted)]">
              {todo.progress}%
            </span>
          )}
        </div>
      </div>

      {shownSubs.length > 0 && (
        <InlineSubtasksPanel
          todo={todo}
          subtasksToShow={shownSubs}
          todayStr={todayStr}
          hiddenCount={
            expanded ? 0 : todo.subtasks.length - shownSubs.length
          }
          onExpandAll={onToggleExpand}
          onToggleSubtask={onToggleSubtask}
          onSelectTodo={() => onSelect()}
          className={displayTime ? "ml-14" : "ml-7"}
        />
      )}
    </div>
  );
}

function GoalCard({
  locale,
  title,
  goals,
  emptyText,
  onSelectTodo,
  onToggleTodoDone,
  onOpenHorizon,
  openLabel,
}: {
  locale: Locale;
  title: string;
  goals: TodoDTO[];
  emptyText: string;
  onSelectTodo: (t: TodoDTO) => void;
  onToggleTodoDone: (t: TodoDTO) => Promise<void>;
  onOpenHorizon: () => void;
  openLabel: string;
}) {
  return (
    <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
      <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-3.5 py-2.5">
        <span className="text-xs font-medium text-[var(--text-secondary)]">
          {title}
        </span>
        <button
          onClick={onOpenHorizon}
          className="inline-flex items-center gap-0.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          {openLabel} <ArrowRight className="h-3 w-3" />
        </button>
      </div>
      {goals.length === 0 ? (
        <div className="px-3.5 py-4 text-xs text-[var(--text-muted)]">
          {emptyText}
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-hairline)]">
          {goals.map((g) => {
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
                <EstimatedDurationBadge todo={g} locale={locale} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
