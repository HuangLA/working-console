"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Calendar, CheckSquare, Clock, Lightbulb, Sparkles, X } from "lucide-react";
import { getLocalTodayStr, getQuickDatePresets } from "@/lib/utils";
import { DurationPicker } from "./ui/duration-picker";
import { MonthCalendarPicker, YearCalendarPicker } from "./ui/period-picker";
import type {
  EstimatedDurationUnit,
  Locale,
  ProjectDTO,
  TodoPeriodType,
  TodoPriority,
} from "@/types/console";

interface QuickCaptureModalProps {
  open: boolean;
  locale: Locale;
  initialMode?: "idea" | "todo";
  initialPeriodType?: TodoPeriodType;
  initialDate?: string | null;
  projects: ProjectDTO[];
  onClose: () => void;
  onCreateIdea: (input: {
    title: string;
    content: string;
    tags: string[];
    pinned: boolean;
  }) => Promise<void>;
  onCreateTodo: (input: {
    title: string;
    description: string;
    priority: TodoPriority;
    projectId: string | null;
    dueDate: string | null;
    dueTime: string | null;
    periodType: TodoPeriodType;
    periodKey: string | null;
    estimatedDurationValue: number | null;
    estimatedDurationUnit: EstimatedDurationUnit | null;
    isToday: boolean;
    tags: string[];
  }) => Promise<void>;
}

export function QuickCaptureModal({
  open,
  locale,
  initialMode = "idea",
  initialPeriodType = "day",
  initialDate = null,
  projects,
  onClose,
  onCreateIdea,
  onCreateTodo,
}: QuickCaptureModalProps) {
  const todayStr = getLocalTodayStr();
  const [mode, setMode] = useState<"idea" | "todo">(initialMode);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [tagsRaw, setTagsRaw] = useState("");
  const [priority, setPriority] = useState<TodoPriority>("medium");
  const [projectId, setProjectId] = useState<string>("");
  const [periodType, setPeriodType] = useState<TodoPeriodType>("day");
  const [dueDate, setDueDate] = useState<string>(todayStr);
  const [dueTime, setDueTime] = useState<string>("");
  const [monthKey, setMonthKey] = useState<string>(todayStr.slice(0, 7));
  const [yearKey, setYearKey] = useState<string>(todayStr.slice(0, 4));
  const [estimatedDurationValue, setEstimatedDurationValue] = useState<
    number | null
  >(null);
  const [estimatedDurationUnit, setEstimatedDurationUnit] =
    useState<EstimatedDurationUnit | null>(null);
  const [isToday, setIsToday] = useState(true);
  const [pinned, setPinned] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const isZh = locale === "zh";
  const presets = getQuickDatePresets(locale);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (open) {
      const today = getLocalTodayStr();
      setMode(initialMode);
      setTitle("");
      setBody("");
      setTagsRaw("");
      setPriority("medium");
      setProjectId("");
      setPeriodType(initialPeriodType);
      setDueDate(initialDate ?? today);
      setDueTime("");
      setMonthKey(today.slice(0, 7));
      setYearKey(today.slice(0, 4));
      setEstimatedDurationValue(null);
      setEstimatedDurationUnit(null);
      setIsToday((initialDate ?? today) === today);
      setPinned(false);
    }
  }, [open, initialMode, initialPeriodType, initialDate]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || submitting) return;
    setSubmitting(true);

    const tags = tagsRaw
      .split(/[,，\s]+/)
      .map((s) => s.trim().replace(/^#/, ""))
      .filter(Boolean);

    try {
      if (mode === "idea") {
        await onCreateIdea({
          title: title.trim(),
          content: body.trim(),
          tags,
          pinned,
        });
      } else {
        const resolvedDate =
          periodType === "day" && dueDate ? dueDate : null;
        const resolvedPeriodKey =
          periodType === "day"
            ? resolvedDate
            : periodType === "month"
              ? monthKey
              : yearKey;

        await onCreateTodo({
          title: title.trim(),
          description: body.trim(),
          priority,
          projectId: projectId || null,
          dueDate: resolvedDate,
          dueTime: periodType === "day" && dueTime ? dueTime : null,
          periodType,
          periodKey: resolvedPeriodKey,
          estimatedDurationValue:
            periodType === "year" ? null : estimatedDurationValue,
          estimatedDurationUnit:
            periodType === "year" ? null : estimatedDurationUnit,
          isToday: periodType === "day" ? isToday : false,
          tags,
        });
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 backdrop-blur-[2px] md:items-center md:p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.985 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="pb-safe max-h-[90dvh] w-full overflow-y-auto rounded-t-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-5 shadow-2xl md:max-w-lg md:rounded-xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-0.5">
                {(["idea", "todo"] as const).map((tab) => {
                  const active = mode === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setMode(tab)}
                      className={`relative flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition ${
                        active
                          ? "text-[var(--text-primary)]"
                          : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="capture-mode-pill"
                          transition={{
                            type: "spring",
                            stiffness: 440,
                            damping: 34,
                          }}
                          className="absolute inset-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] shadow-xs"
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-1.5">
                        {tab === "idea" ? (
                          <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
                        ) : (
                          <CheckSquare className="h-3.5 w-3.5" />
                        )}
                        {tab === "idea"
                          ? isZh
                            ? "记灵感"
                            : "Idea"
                          : isZh
                            ? "建任务 / 日程"
                            : "Task / Goal"}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onClose}
                className="rounded-md p-1 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <input
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  mode === "idea"
                    ? isZh
                      ? "脑海里闪过的想法..."
                      : "What's on your mind..."
                    : periodType === "month"
                      ? isZh
                        ? "本月重点目标..."
                        : "Monthly goal title..."
                      : periodType === "year"
                        ? isZh
                          ? "年度里程碑..."
                          : "Yearly milestone title..."
                        : isZh
                          ? "任务或日程标题..."
                          : "Task or schedule title..."
                }
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-3 py-2 text-sm font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
              />

              <textarea
                rows={2}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={
                  mode === "idea"
                    ? isZh
                      ? "补充背景、链接或备注（支持 Markdown）..."
                      : "Notes or context (Markdown supported)..."
                    : isZh
                      ? "补充任务细节或验收标准..."
                      : "Details or notes..."
                }
                className="w-full resize-none rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
              />

              {mode === "todo" && (
                <div className="space-y-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-3">
                  {/* Period granularity selector */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[var(--text-muted)]">
                      {isZh ? "时间粒度" : "Horizon"}
                    </span>
                    <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-0.5">
                      {(
                        [
                          { id: "day", label: isZh ? "日任务" : "Day" },
                          { id: "month", label: isZh ? "月目标" : "Month" },
                          { id: "year", label: isZh ? "年规划" : "Year" },
                        ] as const
                      ).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setPeriodType(p.id)}
                          className={`rounded px-2.5 py-0.5 text-[11px] font-medium transition ${
                            periodType === p.id
                              ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)]"
                              : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {periodType === "day" && (
                    <>
                      {/* Quick Date Presets */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {presets.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setDueDate(preset.date);
                              setIsToday(preset.date === todayStr);
                            }}
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                              dueDate === preset.date
                                ? "border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                                : "border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            setDueDate("");
                            setDueTime("");
                            setIsToday(false);
                          }}
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                            !dueDate
                              ? "border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                              : "border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          {isZh ? "无日期" : "Unscheduled"}
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div className="flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs">
                          <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                          <input
                            type="date"
                            value={dueDate}
                            onChange={(e) => {
                              const v = e.target.value;
                              setDueDate(v);
                              if (!v) setDueTime("");
                            }}
                            className="font-mono-meta min-w-0 flex-1 bg-transparent text-xs text-[var(--text-primary)] outline-none"
                          />
                          {dueDate && (
                            <button
                              type="button"
                              onClick={() => {
                                setDueDate("");
                                setDueTime("");
                                setIsToday(false);
                              }}
                              aria-label={isZh ? "清除日期" : "Clear date"}
                              className="shrink-0 rounded p-0.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs">
                          <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                          <input
                            type="time"
                            value={dueTime}
                            onChange={(e) => setDueTime(e.target.value)}
                            className="font-mono-meta min-w-0 flex-1 bg-transparent text-xs text-[var(--text-primary)] outline-none"
                          />
                          {dueTime && (
                            <button
                              type="button"
                              onClick={() => setDueTime("")}
                              aria-label={isZh ? "清除时间" : "Clear time"}
                              className="shrink-0 rounded p-0.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </>
                  )}

                  {periodType === "month" && (
                    <MonthCalendarPicker
                      mode="inline"
                      locale={locale}
                      value={monthKey}
                      onChange={setMonthKey}
                      ariaLabel={isZh ? "选择月份" : "Select month"}
                    />
                  )}

                  {periodType === "year" && (
                    <YearCalendarPicker
                      mode="inline"
                      locale={locale}
                      value={Number(yearKey) || Number(todayStr.slice(0, 4))}
                      onChange={(y) => setYearKey(String(y))}
                      ariaLabel={isZh ? "选择年份" : "Select year"}
                    />
                  )}
                </div>
              )}

              {mode === "todo" && periodType !== "year" && (
                <DurationPicker
                  compact
                  locale={locale}
                  value={estimatedDurationValue}
                  unit={estimatedDurationUnit}
                  layoutIdPrefix="capture-duration"
                  onCommit={(nextVal, nextUnit) => {
                    setEstimatedDurationValue(nextVal);
                    setEstimatedDurationUnit(nextUnit);
                  }}
                />
              )}

              <input
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder={
                  isZh
                    ? "标签（空格或逗号分隔，如 agent nas）"
                    : "Tags (space or comma separated)"
                }
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
              />

              {mode === "todo" ? (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={priority}
                    onChange={(e) =>
                      setPriority(e.target.value as TodoPriority)
                    }
                    className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none"
                  >
                    <option value="urgent">
                      {isZh ? "优先级：紧急" : "Priority: Urgent"}
                    </option>
                    <option value="high">
                      {isZh ? "优先级：高" : "Priority: High"}
                    </option>
                    <option value="medium">
                      {isZh ? "优先级：中" : "Priority: Medium"}
                    </option>
                    <option value="low">
                      {isZh ? "优先级：低" : "Priority: Low"}
                    </option>
                  </select>

                  <select
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none"
                  >
                    <option value="">
                      {isZh ? "无归属项目" : "No Project"}
                    </option>
                    {projects
                      .filter((p) => p.status === "active")
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>

                  {periodType === "day" && (
                    <button
                      type="button"
                      onClick={() => setIsToday((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
                        isToday
                          ? "border-[var(--border-strong)] bg-[var(--bg-active)] text-[var(--text-primary)]"
                          : "border-[var(--border-hairline)] text-[var(--text-muted)]"
                      }`}
                    >
                      <Sparkles className="h-3 w-3" />
                      {isZh ? "今日聚焦" : "Today"}
                    </button>
                  )}
                </div>
              ) : (
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={pinned}
                    onChange={(e) => setPinned(e.target.checked)}
                    className="rounded border-[var(--border-strong)] accent-zinc-900 dark:accent-zinc-100"
                  />
                  {isZh ? "置顶到收件箱顶部" : "Pin to top of Idea Inbox"}
                </label>
              )}

              <div className="flex justify-end gap-2 border-t border-[var(--border-hairline)] pt-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-secondary rounded-lg px-3.5 py-1.5 text-xs font-medium"
                >
                  {isZh ? "取消" : "Cancel"}
                </button>
                <button
                  type="submit"
                  disabled={!title.trim() || submitting}
                  className="btn-primary rounded-lg px-4 py-1.5 text-xs font-medium disabled:opacity-45"
                >
                  {submitting
                    ? isZh
                      ? "保存中..."
                      : "Saving..."
                    : mode === "idea"
                      ? isZh
                        ? "存入收件箱"
                        : "Save Idea"
                      : isZh
                        ? "创建"
                        : "Create"}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
