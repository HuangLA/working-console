"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  Bot,
  Calendar,
  Check,
  Clock,
  Loader2,
  Pencil,
  Pin,
  Plus,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { CopyBundle } from "@/lib/i18n";
import {
  addDays,
  formatDateTime,
  getLocalTodayStr,
  getQuickDatePresets,
  PRIORITY_META,
  STATUS_META,
} from "@/lib/utils";
import type {
  EstimatedDurationUnit,
  IdeaDTO,
  Locale,
  ProjectDTO,
  Subtask,
  TodoDTO,
  TodoPeriodType,
  TodoPriority,
  TodoStatus,
} from "@/types/console";
import { SourceBadge } from "./ui/badges";
import { DurationPicker } from "./ui/duration-picker";
import { MonthCalendarPicker, YearCalendarPicker } from "./ui/period-picker";
import { useToast } from "./ui/toast";

interface DetailDrawerProps {
  locale: Locale;
  copy: CopyBundle;
  selectedTodo: TodoDTO | null;
  selectedIdea: IdeaDTO | null;
  projects: ProjectDTO[];
  onClose: () => void;
  onUpdateTodo: (
    id: string,
    patch: Partial<{
      title: string;
      description: string;
      status: TodoStatus;
      priority: TodoPriority;
      progress: number;
      projectId: string | null;
      dueDate: string | null;
      dueTime: string | null;
      periodType: TodoPeriodType;
      periodKey: string | null;
      estimatedDurationValue: number | null;
      estimatedDurationUnit: EstimatedDurationUnit | null;
      isToday: boolean;
      subtasks: Subtask[];
    }>
  ) => Promise<void>;
  onAddTodoLog: (
    todoId: string,
    content: string,
    progress?: number,
    clientRequestId?: string
  ) => Promise<boolean>;
  onDeleteTodoLog: (todoId: string, logId: string) => Promise<void>;
  onDeleteTodo: (id: string) => Promise<void>;
  onUpdateIdea: (
    id: string,
    patch: Partial<{
      title: string;
      content: string;
      pinned: boolean;
      status: "inbox" | "promoted" | "archived";
    }>
  ) => Promise<void>;
  onPromoteIdea: (id: string) => Promise<void>;
  onDeleteIdea: (id: string) => Promise<void>;
}

export function DetailDrawer({
  locale,
  copy,
  selectedTodo,
  selectedIdea,
  projects,
  onClose,
  onUpdateTodo,
  onAddTodoLog,
  onDeleteTodoLog,
  onDeleteTodo,
  onUpdateIdea,
  onPromoteIdea,
  onDeleteIdea,
}: DetailDrawerProps) {
  const { toast } = useToast();
  const isOpen = Boolean(selectedTodo || selectedIdea);
  const isZh = locale === "zh";
  const presets = getQuickDatePresets(locale);
  const todayStr = getLocalTodayStr();

  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [newSubtask, setNewSubtask] = useState("");
  const [newSubtaskDueDate, setNewSubtaskDueDate] = useState("");
  const [newSubtaskDueTime, setNewSubtaskDueTime] = useState("");
  const [showNewSubtaskDate, setShowNewSubtaskDate] = useState(false);
  const [editingSubtaskDateId, setEditingSubtaskDateId] = useState<
    string | null
  >(null);
  const [editingSubtaskId, setEditingSubtaskId] = useState<string | null>(null);
  const [editingSubtaskTitle, setEditingSubtaskTitle] = useState("");
  const [logContent, setLogContent] = useState("");
  const [logProgress, setLogProgress] = useState<number>(0);
  const [submittingLog, setSubmittingLog] = useState(false);
  const [submittingSubtask, setSubmittingSubtask] = useState(false);
  const [deletingLogIds, setDeletingLogIds] = useState<Set<string>>(new Set());
  const submittingLogRef = useRef(false);
  const submittingSubtaskRef = useRef(false);
  const pendingLogReqIdRef = useRef<string | null>(null);
  const subtaskEditActionRef = useRef<"idle" | "saving" | "canceling">("idle");
  const logInputRef = useRef<HTMLTextAreaElement>(null);
  const titleInputRef = useRef<HTMLTextAreaElement>(null);
  const notesInputRef = useRef<HTMLTextAreaElement>(null);
  const subtaskInputRef = useRef<HTMLTextAreaElement>(null);
  const editSubtaskInputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = logInputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 192)}px`;
  }, [logContent]);

  useEffect(() => {
    if (!isOpen) return;
    const resizeTitle = () => {
      const el = titleInputRef.current;
      if (!el) return;
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    };
    resizeTitle();
    const raf = requestAnimationFrame(resizeTitle);
    window.addEventListener("resize", resizeTitle);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resizeTitle);
    };
  }, [title, isOpen, selectedTodo?.id, selectedIdea?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const resizeNotes = () => {
      const el = notesInputRef.current;
      if (!el) return;
      el.style.height = "auto";
      el.style.height = `${Math.max(76, Math.min(el.scrollHeight, 320))}px`;
    };
    resizeNotes();
    const raf = requestAnimationFrame(resizeNotes);
    return () => cancelAnimationFrame(raf);
  }, [notes, isOpen, selectedTodo?.id, selectedIdea?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const el = subtaskInputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [newSubtask, isOpen, selectedTodo?.id]);

  useEffect(() => {
    setEditingSubtaskDateId(null);
    setEditingSubtaskId(null);
    setEditingSubtaskTitle("");
    subtaskEditActionRef.current = "idle";
    setNewSubtaskDueDate("");
    setNewSubtaskDueTime("");
    setShowNewSubtaskDate(false);
  }, [selectedTodo?.id, selectedIdea?.id]);

  useEffect(() => {
    if (!editingSubtaskId) return;
    const el = editSubtaskInputRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [editingSubtaskId]);

  useEffect(() => {
    if (!editingSubtaskId) return;
    const el = editSubtaskInputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [editingSubtaskTitle, editingSubtaskId]);

  useEffect(() => {
    if (selectedTodo) {
      setTitle(selectedTodo.title);
      setNotes(selectedTodo.description);
      setLogProgress(selectedTodo.progress);
      setLogContent("");
      setNewSubtask("");
      pendingLogReqIdRef.current = null;
    } else if (selectedIdea) {
      setTitle(selectedIdea.title);
      setNotes(selectedIdea.content);
    }
  }, [selectedTodo, selectedIdea]);

  async function handleAddSubtask(
    e: React.FormEvent | React.KeyboardEvent
  ) {
    e.preventDefault();
    if (!selectedTodo || !newSubtask.trim() || submittingSubtaskRef.current) {
      return;
    }
    submittingSubtaskRef.current = true;
    setSubmittingSubtask(true);
    try {
      const wasDone = selectedTodo.status === "done";
      const dueDate = newSubtaskDueDate || null;
      const next: Subtask[] = [
        ...selectedTodo.subtasks,
        {
          id: `sub_${Date.now().toString(36)}`,
          title: newSubtask.trim(),
          done: false,
          dueDate,
          dueTime: dueDate ? newSubtaskDueTime || null : null,
        },
      ];
      setNewSubtask("");
      setNewSubtaskDueDate("");
      setNewSubtaskDueTime("");
      setShowNewSubtaskDate(false);
      await onUpdateTodo(selectedTodo.id, { subtasks: next });
      if (wasDone) {
        toast(
          isZh
            ? "已添加子任务，任务自动回退至「进行中」"
            : "Subtask added — task moved back to In Progress",
          "info"
        );
      }
    } finally {
      submittingSubtaskRef.current = false;
      setSubmittingSubtask(false);
    }
  }

  async function handleToggleSubtask(subId: string) {
    if (!selectedTodo) return;
    const next = selectedTodo.subtasks.map((s) =>
      s.id === subId ? { ...s, done: !s.done } : s
    );
    const willReopen =
      selectedTodo.status === "done" && next.some((s) => !s.done);
    await onUpdateTodo(selectedTodo.id, { subtasks: next });
    if (willReopen) {
      toast(
        isZh
          ? "子任务未完成，任务自动回退至「进行中」"
          : "Incomplete subtask — task moved back to In Progress",
        "info"
      );
    }
  }

  async function handleRemoveSubtask(subId: string) {
    if (!selectedTodo) return;
    const next = selectedTodo.subtasks.filter((s) => s.id !== subId);
    if (editingSubtaskDateId === subId) {
      setEditingSubtaskDateId(null);
    }
    if (editingSubtaskId === subId) {
      subtaskEditActionRef.current = "canceling";
      setEditingSubtaskId(null);
      setEditingSubtaskTitle("");
    }
    await onUpdateTodo(selectedTodo.id, { subtasks: next });
  }

  function startEditSubtask(sub: Subtask) {
    subtaskEditActionRef.current = "idle";
    setEditingSubtaskId(sub.id);
    setEditingSubtaskTitle(sub.title);
  }

  function cancelEditSubtask() {
    subtaskEditActionRef.current = "canceling";
    setEditingSubtaskId(null);
    setEditingSubtaskTitle("");
  }

  async function commitEditSubtask(subId: string) {
    if (subtaskEditActionRef.current !== "idle") return;
    subtaskEditActionRef.current = "saving";
    const trimmed = editingSubtaskTitle.trim();
    setEditingSubtaskId(null);
    setEditingSubtaskTitle("");
    const existing = selectedTodo?.subtasks.find((s) => s.id === subId);
    if (!selectedTodo || !existing || !trimmed || trimmed === existing.title) {
      subtaskEditActionRef.current = "idle";
      return;
    }
    const next = selectedTodo.subtasks.map((s) =>
      s.id === subId ? { ...s, title: trimmed } : s
    );
    try {
      await onUpdateTodo(selectedTodo.id, { subtasks: next });
    } finally {
      subtaskEditActionRef.current = "idle";
    }
  }

  async function handleUpdateSubtaskSchedule(
    subId: string,
    dueDate: string | null,
    dueTime: string | null
  ) {
    if (!selectedTodo) return;
    const normalizedDate = dueDate || null;
    const normalizedTime = normalizedDate ? dueTime || null : null;
    const next = selectedTodo.subtasks.map((s) =>
      s.id === subId
        ? { ...s, dueDate: normalizedDate, dueTime: normalizedTime }
        : s
    );
    await onUpdateTodo(selectedTodo.id, { subtasks: next });
  }

  async function handlePostLog(e: React.FormEvent | React.KeyboardEvent) {
    e.preventDefault();
    if (!selectedTodo || !logContent.trim() || submittingLogRef.current) {
      return;
    }
    submittingLogRef.current = true;
    setSubmittingLog(true);
    try {
      if (!pendingLogReqIdRef.current) {
        pendingLogReqIdRef.current = `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      }
      const ok = await onAddTodoLog(
        selectedTodo.id,
        logContent.trim(),
        logProgress,
        pendingLogReqIdRef.current
      );
      if (ok) {
        setLogContent("");
        pendingLogReqIdRef.current = null;
      }
    } finally {
      submittingLogRef.current = false;
      setSubmittingLog(false);
    }
  }

  async function handleDeleteLog(logId: string) {
    if (!selectedTodo || deletingLogIds.has(logId)) return;
    setDeletingLogIds((prev) => new Set(prev).add(logId));
    try {
      await onDeleteTodoLog(selectedTodo.id, logId);
    } finally {
      setDeletingLogIds((prev) => {
        const next = new Set(prev);
        next.delete(logId);
        return next;
      });
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-40 flex items-end justify-end bg-black/30 backdrop-blur-[1px] md:items-stretch"
        >
          <motion.aside
            initial={{ x: "100%", y: 0 }}
            animate={{ x: 0, y: 0 }}
            exit={{ x: "100%", y: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)] shadow-2xl md:max-h-dvh md:w-[460px] md:rounded-none md:border-t-0 md:border-l"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3">
              <div className="flex items-center gap-2">
                <span className="font-mono-meta text-[11px] font-medium tracking-wide text-[var(--text-muted)] uppercase">
                  {selectedTodo ? "Task Inspector" : "Idea Detail"}
                </span>
                {selectedTodo && <SourceBadge source={selectedTodo.source} />}
                {selectedIdea && <SourceBadge source={selectedIdea.source} />}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={async () => {
                    if (selectedTodo) {
                      await onDeleteTodo(selectedTodo.id);
                    } else if (selectedIdea) {
                      await onDeleteIdea(selectedIdea.id);
                    }
                    onClose();
                  }}
                  className="rounded-md p-1.5 text-[var(--text-muted)] transition hover:bg-rose-500/10 hover:text-rose-500"
                  title={copy.common.delete}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-md p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  title={copy.common.close}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="pb-safe flex-1 space-y-5 overflow-y-auto p-5">
              {/* Editable Title */}
              <textarea
                ref={titleInputRef}
                rows={1}
                value={title}
                onChange={(e) =>
                  setTitle(e.target.value.replace(/\r?\n/g, " "))
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    e.currentTarget.blur();
                  }
                }}
                onBlur={() => {
                  const trimmed = title.trim();
                  if (!trimmed) return;
                  if (selectedTodo && trimmed !== selectedTodo.title) {
                    onUpdateTodo(selectedTodo.id, { title: trimmed });
                  } else if (selectedIdea && trimmed !== selectedIdea.title) {
                    onUpdateIdea(selectedIdea.id, { title: trimmed });
                  }
                }}
                className="font-editorial block w-full resize-none overflow-hidden bg-transparent text-2xl leading-snug font-normal break-words text-[var(--text-primary)] outline-none"
              />

              {selectedTodo && (
                <>
                  {/* Metadata Grid */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                        {isZh ? "状态" : "Status"}
                      </label>
                      <select
                        value={selectedTodo.status}
                        onChange={(e) =>
                          onUpdateTodo(selectedTodo.id, {
                            status: e.target.value as TodoStatus,
                          })
                        }
                        className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none"
                      >
                        {(Object.keys(STATUS_META) as TodoStatus[]).map((s) => (
                          <option key={s} value={s}>
                            {copy.statuses[s]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                        {isZh ? "优先级" : "Priority"}
                      </label>
                      <select
                        value={selectedTodo.priority}
                        onChange={(e) =>
                          onUpdateTodo(selectedTodo.id, {
                            priority: e.target.value as TodoPriority,
                          })
                        }
                        className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none"
                      >
                        {(Object.keys(PRIORITY_META) as TodoPriority[]).map(
                          (p) => (
                            <option key={p} value={p}>
                              {copy.priorities[p]}
                            </option>
                          )
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                        {isZh ? "所属项目" : "Project"}
                      </label>
                      <select
                        value={selectedTodo.projectId || ""}
                        onChange={(e) =>
                          onUpdateTodo(selectedTodo.id, {
                            projectId: e.target.value || null,
                          })
                        }
                        className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none"
                      >
                        <option value="">
                          {isZh ? "无归属项目" : "No Project"}
                        </option>
                        {projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-end">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateTodo(selectedTodo.id, {
                            isToday: !selectedTodo.isToday,
                          })
                        }
                        className={`flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                          selectedTodo.isToday
                            ? "border-[var(--border-strong)] bg-[var(--bg-active)] text-[var(--text-primary)]"
                            : "border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {selectedTodo.isToday
                          ? isZh
                            ? "已在今日聚焦"
                            : "Pinned to Today"
                          : isZh
                            ? "加入今日聚焦"
                            : "Add to Today"}
                      </button>
                    </div>
                  </div>

                  {/* Time & Horizon Section */}
                  <div className="space-y-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-[var(--text-muted)]">
                        {isZh ? "时间规划 (年 / 月 / 日)" : "Schedule & Horizon"}
                      </span>
                      <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-0.5">
                        {(
                          [
                            { id: "day", label: isZh ? "日" : "Day" },
                            { id: "month", label: isZh ? "月" : "Month" },
                            { id: "year", label: isZh ? "年" : "Year" },
                          ] as const
                        ).map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() =>
                              onUpdateTodo(selectedTodo.id, {
                                periodType: p.id,
                                periodKey:
                                  p.id === "day"
                                    ? selectedTodo.dueDate || todayStr
                                    : p.id === "month"
                                      ? todayStr.slice(0, 7)
                                      : todayStr.slice(0, 4),
                                ...(p.id === "day" && !selectedTodo.dueDate
                                  ? { dueDate: todayStr }
                                  : {}),
                              })
                            }
                            className={`rounded px-2 py-0.5 text-[11px] font-medium transition ${
                              selectedTodo.periodType === p.id
                                ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)]"
                                : "text-[var(--text-muted)]"
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {selectedTodo.periodType === "day" && (
                      <>
                        <div className="flex flex-wrap gap-1.5">
                          {presets.map((preset) => (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() =>
                                onUpdateTodo(selectedTodo.id, {
                                  dueDate: preset.date,
                                  isToday: preset.date === todayStr,
                                })
                              }
                              className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                                selectedTodo.dueDate === preset.date
                                  ? "border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                                  : "border-[var(--border-hairline)] text-[var(--text-muted)]"
                              }`}
                            >
                              {preset.label}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateTodo(selectedTodo.id, {
                                dueDate: null,
                                dueTime: null,
                                periodKey: null,
                              })
                            }
                            className="rounded-md border border-[var(--border-hairline)] px-2 py-0.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          >
                            {isZh ? "清除" : "Clear"}
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div className="flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs">
                            <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                            <input
                              type="date"
                              value={selectedTodo.dueDate || ""}
                              onChange={(e) => {
                                const v = e.target.value || null;
                                onUpdateTodo(selectedTodo.id, {
                                  dueDate: v,
                                  periodKey: v,
                                  ...(v ? {} : { dueTime: null }),
                                });
                              }}
                              className="font-mono-meta min-w-0 flex-1 bg-transparent text-xs text-[var(--text-primary)] outline-none"
                            />
                            {selectedTodo.dueDate && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateTodo(selectedTodo.id, {
                                    dueDate: null,
                                    dueTime: null,
                                    periodKey: null,
                                  })
                                }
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
                              value={selectedTodo.dueTime || ""}
                              onChange={(e) =>
                                onUpdateTodo(selectedTodo.id, {
                                  dueTime: e.target.value || null,
                                })
                              }
                              className="font-mono-meta min-w-0 flex-1 bg-transparent text-xs text-[var(--text-primary)] outline-none"
                            />
                            {selectedTodo.dueTime && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateTodo(selectedTodo.id, {
                                    dueTime: null,
                                  })
                                }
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

                    {selectedTodo.periodType === "month" && (
                      <MonthCalendarPicker
                        mode="collapsible"
                        locale={locale}
                        value={
                          selectedTodo.periodKey &&
                          /^\d{4}-\d{2}$/.test(selectedTodo.periodKey)
                            ? selectedTodo.periodKey
                            : todayStr.slice(0, 7)
                        }
                        onChange={(val) =>
                          onUpdateTodo(selectedTodo.id, { periodKey: val })
                        }
                        ariaLabel={isZh ? "选择月份" : "Select month"}
                      />
                    )}

                    {selectedTodo.periodType === "year" && (
                      <YearCalendarPicker
                        mode="collapsible"
                        locale={locale}
                        value={
                          selectedTodo.periodKey &&
                          /^\d{4}$/.test(selectedTodo.periodKey)
                            ? Number(selectedTodo.periodKey)
                            : Number(todayStr.slice(0, 4))
                        }
                        onChange={(yr) =>
                          onUpdateTodo(selectedTodo.id, {
                            periodKey: String(yr),
                          })
                        }
                        ariaLabel={isZh ? "选择年份" : "Select year"}
                      />
                    )}
                  </div>

                  {/* Estimated Duration (main tasks only; hidden for year goals) */}
                  {selectedTodo.periodType !== "year" && (
                    <DurationPicker
                      locale={locale}
                      value={selectedTodo.estimatedDurationValue ?? null}
                      unit={selectedTodo.estimatedDurationUnit ?? null}
                      layoutIdPrefix="drawer-duration"
                      onCommit={(nextVal, nextUnit) => {
                        void onUpdateTodo(selectedTodo.id, {
                          estimatedDurationValue: nextVal,
                          estimatedDurationUnit: nextUnit,
                        });
                      }}
                    />
                  )}

                  {/* Progress Slider */}
                  <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-3">
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--text-secondary)]">
                        {isZh ? "完成进度" : "Progress"}
                      </span>
                      <span className="font-mono-meta font-semibold text-[var(--text-primary)]">
                        {logProgress}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={logProgress}
                      onChange={(e) => setLogProgress(Number(e.target.value))}
                      onMouseUp={() => {
                        if (logProgress !== selectedTodo.progress) {
                          onUpdateTodo(selectedTodo.id, {
                            progress: logProgress,
                          });
                        }
                      }}
                      onTouchEnd={() => {
                        if (logProgress !== selectedTodo.progress) {
                          onUpdateTodo(selectedTodo.id, {
                            progress: logProgress,
                          });
                        }
                      }}
                      className="w-full accent-zinc-900 dark:accent-zinc-100"
                    />
                  </div>

                  {/* Description */}
                  <div>
                    <label className="mb-1.5 block text-[11px] font-medium text-[var(--text-muted)]">
                      {isZh ? "任务详情 / 备注" : "Description / Notes"}
                    </label>
                    <textarea
                      ref={notesInputRef}
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      onBlur={() => {
                        if (notes !== selectedTodo.description) {
                          onUpdateTodo(selectedTodo.id, { description: notes });
                        }
                      }}
                      placeholder={
                        isZh
                          ? "添加详细描述或工作背景..."
                          : "Add task details or context..."
                      }
                      className="max-h-80 w-full resize-none overflow-y-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-2.5 text-xs leading-relaxed break-words text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
                    />
                  </div>

                  {/* Subtasks */}
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[11px] font-medium text-[var(--text-muted)]">
                        {isZh ? "子任务" : "Subtasks"} (
                        <span className="font-mono-meta">
                          {selectedTodo.subtasks.filter((s) => s.done).length}/
                          {selectedTodo.subtasks.length}
                        </span>
                        )
                      </span>
                    </div>
                    <div className="divide-y divide-[var(--border-hairline)] rounded-lg border border-[var(--border-hairline)]">
                      {selectedTodo.subtasks.map((sub) => {
                        const subDate = sub.dueDate || "";
                        const subTime = sub.dueTime || "";
                        const isOverdueSub =
                          !sub.done && Boolean(subDate) && subDate < todayStr;
                        const isDueTodaySub = !sub.done && subDate === todayStr;
                        const isEditingDate = editingSubtaskDateId === sub.id;
                        const isEditingTitle = editingSubtaskId === sub.id;

                        return (
                          <div key={sub.id} className="group px-3 py-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                                <button
                                  type="button"
                                  onClick={() => handleToggleSubtask(sub.id)}
                                  aria-label={
                                    sub.done
                                      ? isZh
                                        ? `标记子任务为未完成：${sub.title}`
                                        : `Mark subtask incomplete: ${sub.title}`
                                      : isZh
                                        ? `标记子任务为已完成：${sub.title}`
                                        : `Mark subtask complete: ${sub.title}`
                                  }
                                  className={`mt-[1px] flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition ${
                                    sub.done
                                      ? "border-emerald-600 bg-emerald-600 text-white"
                                      : "border-[var(--border-strong)]"
                                  }`}
                                >
                                  {sub.done && <Check className="h-2.5 w-2.5" />}
                                </button>
                                <div className="min-w-0 flex-1">
                                  {isEditingTitle ? (
                                    <textarea
                                      ref={editSubtaskInputRef}
                                      rows={1}
                                      value={editingSubtaskTitle}
                                      onChange={(e) =>
                                        setEditingSubtaskTitle(
                                          e.target.value.replace(/\r?\n/g, " ")
                                        )
                                      }
                                      onBlur={() =>
                                        void commitEditSubtask(sub.id)
                                      }
                                      onKeyDown={(e) => {
                                        if (
                                          e.key === "Enter" &&
                                          !e.nativeEvent.isComposing
                                        ) {
                                          e.preventDefault();
                                          void commitEditSubtask(sub.id);
                                        } else if (e.key === "Escape") {
                                          e.preventDefault();
                                          cancelEditSubtask();
                                        }
                                      }}
                                      aria-label={
                                        isZh ? "编辑子任务标题" : "Edit subtask title"
                                      }
                                      className="w-full min-w-0 resize-none overflow-hidden rounded border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-xs leading-snug break-words text-[var(--text-primary)] outline-none"
                                    />
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => startEditSubtask(sub)}
                                      title={
                                        isZh
                                          ? "点击编辑子任务"
                                          : "Click to edit subtask"
                                      }
                                      className={`-mx-0.5 w-full min-w-0 flex-1 cursor-text rounded px-0.5 text-left text-xs leading-snug break-words transition hover:bg-[var(--bg-hover)] ${
                                        sub.done
                                          ? "text-[var(--text-muted)] line-through"
                                          : "text-[var(--text-primary)]"
                                      }`}
                                    >
                                      {sub.title}
                                    </button>
                                  )}
                                </div>
                              </div>

                              <div className="mt-[1px] flex shrink-0 items-center gap-1">
                                {isEditingTitle ? (
                                  <>
                                    <button
                                      type="button"
                                      onMouseDown={(e) => e.preventDefault()}
                                      onClick={() =>
                                        void commitEditSubtask(sub.id)
                                      }
                                      title={isZh ? "保存" : "Save"}
                                      aria-label={isZh ? "保存子任务" : "Save subtask"}
                                      className="rounded p-0.5 text-emerald-600 transition hover:bg-emerald-500/10 dark:text-emerald-400"
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onMouseDown={(e) => e.preventDefault()}
                                      onClick={cancelEditSubtask}
                                      title={isZh ? "取消" : "Cancel"}
                                      aria-label={isZh ? "取消编辑" : "Cancel edit"}
                                      className="rounded p-0.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => startEditSubtask(sub)}
                                      title={
                                        isZh ? "编辑子任务" : "Edit subtask"
                                      }
                                      aria-label={
                                        isZh ? "编辑子任务" : "Edit subtask"
                                      }
                                      className="rounded p-0.5 text-[var(--text-muted)] opacity-75 transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] md:opacity-0 md:group-hover:opacity-100"
                                    >
                                      <Pencil className="h-3 w-3" />
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEditingSubtaskDateId((prev) =>
                                          prev === sub.id ? null : sub.id
                                        )
                                      }
                                      title={
                                        isZh
                                          ? "设置子任务日期/时间"
                                          : "Set subtask date/time"
                                      }
                                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] transition ${
                                        subDate
                                          ? isOverdueSub
                                            ? "bg-rose-500/10 font-medium text-rose-500"
                                            : isDueTodaySub
                                              ? "bg-sky-500/10 font-medium text-sky-600 dark:text-sky-400"
                                              : "bg-[var(--bg-sidebar)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                                          : isEditingDate
                                            ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
                                            : "text-[var(--text-muted)] opacity-75 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] md:opacity-0 md:group-hover:opacity-100"
                                      }`}
                                    >
                                      <Calendar className="h-3 w-3 shrink-0" />
                                      {subDate && (
                                        <span className="font-mono-meta">
                                          {subDate.slice(5)}
                                          {subTime ? ` ${subTime}` : ""}
                                        </span>
                                      )}
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => handleRemoveSubtask(sub.id)}
                                      className="rounded p-0.5 text-[var(--text-muted)] opacity-75 transition hover:text-rose-500 md:opacity-0 md:group-hover:opacity-100"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>

                            {isEditingDate && (
                              <div className="mt-2 ml-6 space-y-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleUpdateSubtaskSchedule(
                                        sub.id,
                                        todayStr,
                                        subTime || null
                                      )
                                    }
                                    className={`rounded border px-2 py-0.5 text-[10px] font-medium transition ${
                                      subDate === todayStr
                                        ? "border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                                        : "border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                                    }`}
                                  >
                                    {isZh ? "今天" : "Today"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleUpdateSubtaskSchedule(
                                        sub.id,
                                        addDays(todayStr, 1),
                                        subTime || null
                                      )
                                    }
                                    className={`rounded border px-2 py-0.5 text-[10px] font-medium transition ${
                                      subDate === addDays(todayStr, 1)
                                        ? "border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                                        : "border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                                    }`}
                                  >
                                    {isZh ? "明天" : "Tomorrow"}
                                  </button>
                                  {(subDate || subTime) && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleUpdateSubtaskSchedule(
                                          sub.id,
                                          null,
                                          null
                                        )
                                      }
                                      className="rounded border border-[var(--border-hairline)] px-2 py-0.5 text-[10px] text-rose-500 transition hover:border-rose-500/40 hover:bg-rose-500/10"
                                    >
                                      {isZh ? "清空时间" : "Clear"}
                                    </button>
                                  )}
                                </div>

                                <div className="grid grid-cols-2 gap-1.5">
                                  <div className="flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px]">
                                    <Calendar className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                                    <input
                                      type="date"
                                      value={subDate}
                                      onChange={(e) => {
                                        const v = e.target.value || null;
                                        void handleUpdateSubtaskSchedule(
                                          sub.id,
                                          v,
                                          v ? subTime || null : null
                                        );
                                      }}
                                      className="font-mono-meta min-w-0 flex-1 bg-transparent text-[11px] text-[var(--text-primary)] outline-none"
                                    />
                                    {subDate && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleUpdateSubtaskSchedule(
                                            sub.id,
                                            null,
                                            null
                                          )
                                        }
                                        aria-label={
                                          isZh ? "清除日期" : "Clear date"
                                        }
                                        className="shrink-0 rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                                      >
                                        <X className="h-2.5 w-2.5" />
                                      </button>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px]">
                                    <Clock className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                                    <input
                                      type="time"
                                      value={subTime}
                                      onChange={(e) => {
                                        const tVal = e.target.value || null;
                                        void handleUpdateSubtaskSchedule(
                                          sub.id,
                                          subDate || (tVal ? todayStr : null),
                                          tVal
                                        );
                                      }}
                                      className="font-mono-meta min-w-0 flex-1 bg-transparent text-[11px] text-[var(--text-primary)] outline-none"
                                    />
                                    {subTime && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleUpdateSubtaskSchedule(
                                            sub.id,
                                            subDate || null,
                                            null
                                          )
                                        }
                                        aria-label={
                                          isZh ? "清除时间" : "Clear time"
                                        }
                                        className="shrink-0 rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                                      >
                                        <X className="h-2.5 w-2.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}

                      <form onSubmit={handleAddSubtask} className="px-3 py-1.5">
                        <div className="flex items-start gap-1.5">
                          <textarea
                            ref={subtaskInputRef}
                            rows={1}
                            value={newSubtask}
                            disabled={submittingSubtask}
                            onChange={(e) =>
                              setNewSubtask(
                                e.target.value.replace(/\r?\n/g, " ")
                              )
                            }
                            onKeyDown={(e) => {
                              if (
                                e.key === "Enter" &&
                                !e.shiftKey &&
                                !e.nativeEvent.isComposing
                              ) {
                                e.preventDefault();
                                void handleAddSubtask(e);
                              }
                            }}
                            placeholder={isZh ? "添加子任务..." : "Add subtask..."}
                            className="max-h-30 flex-1 resize-none overflow-y-auto bg-transparent py-1 text-xs leading-snug break-words text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none disabled:opacity-60"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setShowNewSubtaskDate((prev) => !prev)
                            }
                            title={
                              isZh
                                ? "为新子任务指定日期/时间"
                                : "Set date/time for new subtask"
                            }
                            className={`mt-0.5 shrink-0 rounded p-1 transition ${
                              newSubtaskDueDate || showNewSubtaskDate
                                ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
                                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                            }`}
                          >
                            <Calendar className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="submit"
                            disabled={!newSubtask.trim() || submittingSubtask}
                            className="mt-0.5 shrink-0 rounded p-1 text-[var(--text-muted)] transition hover:text-[var(--text-primary)] disabled:opacity-35"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {(showNewSubtaskDate || newSubtaskDueDate) && (
                          <div className="mt-1.5 grid grid-cols-2 gap-1.5 pb-1">
                            <div className="flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-2 py-1 text-[11px]">
                              <Calendar className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                              <input
                                type="date"
                                value={newSubtaskDueDate}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  setNewSubtaskDueDate(v);
                                  if (!v) setNewSubtaskDueTime("");
                                }}
                                className="font-mono-meta min-w-0 flex-1 bg-transparent text-[11px] text-[var(--text-primary)] outline-none"
                              />
                              {newSubtaskDueDate && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setNewSubtaskDueDate("");
                                    setNewSubtaskDueTime("");
                                  }}
                                  aria-label={isZh ? "清除日期" : "Clear date"}
                                  className="shrink-0 rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                                >
                                  <X className="h-2.5 w-2.5" />
                                </button>
                              )}
                            </div>
                            <div className="flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-2 py-1 text-[11px]">
                              <Clock className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                              <input
                                type="time"
                                value={newSubtaskDueTime}
                                onChange={(e) => {
                                  const tVal = e.target.value;
                                  setNewSubtaskDueTime(tVal);
                                  if (tVal && !newSubtaskDueDate) {
                                    setNewSubtaskDueDate(todayStr);
                                  }
                                }}
                                className="font-mono-meta min-w-0 flex-1 bg-transparent text-[11px] text-[var(--text-primary)] outline-none"
                              />
                              {newSubtaskDueTime && (
                                <button
                                  type="button"
                                  onClick={() => setNewSubtaskDueTime("")}
                                  aria-label={isZh ? "清除时间" : "Clear time"}
                                  className="shrink-0 rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                                >
                                  <X className="h-2.5 w-2.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </form>
                    </div>
                  </div>

                  {/* Worklogs */}
                  <div>
                    <span className="mb-2 block text-[11px] font-medium text-[var(--text-muted)]">
                      {isZh ? "工作日志 (Worklog)" : "Worklog"}
                    </span>
                    <form
                      onSubmit={handlePostLog}
                      className="mb-3 overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] focus-within:border-[var(--border-strong)]"
                    >
                      <textarea
                        ref={logInputRef}
                        rows={2}
                        value={logContent}
                        disabled={submittingLog}
                        onChange={(e) => {
                          pendingLogReqIdRef.current = null;
                          setLogContent(e.target.value);
                        }}
                        onKeyDown={(e) => {
                          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                            void handlePostLog(e);
                          }
                        }}
                        placeholder={
                          isZh
                            ? "记录一条最新推进情况（支持多行输入与自动换行）..."
                            : "Log a progress update (supports multiline & auto-wrap)..."
                        }
                        className="max-h-48 w-full resize-none overflow-y-auto bg-transparent px-3 pt-2.5 pb-1.5 text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none disabled:opacity-60"
                      />
                      <div className="flex items-center justify-between border-t border-[var(--border-hairline)] bg-[var(--bg-elevated)]/60 px-2.5 py-1.5">
                        <span className="font-mono-meta text-[10px] text-[var(--text-muted)]">
                          {isZh ? "⌘/Ctrl + Enter 发送" : "⌘/Ctrl + Enter to send"}
                        </span>
                        <button
                          type="submit"
                          disabled={!logContent.trim() || submittingLog}
                          className="btn-primary inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium disabled:opacity-40"
                        >
                          {submittingLog ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Send className="h-3 w-3" />
                          )}
                          <span>
                            {submittingLog
                              ? isZh
                                ? "发送中..."
                                : "Sending..."
                              : isZh
                                ? "记录"
                                : "Log"}
                          </span>
                        </button>
                      </div>
                    </form>

                    <div className="divide-y divide-[var(--border-hairline)] rounded-lg border border-[var(--border-hairline)]">
                      {(selectedTodo.logs || []).length === 0 ? (
                        <p className="p-3 text-xs text-[var(--text-muted)]">
                          {isZh
                            ? "暂无工作日志，你或 AI Agent 都可以在这里追加进度。"
                            : "No worklogs yet."}
                        </p>
                      ) : (
                        selectedTodo.logs?.map((log) => (
                          <div key={log.id} className="group p-3">
                            <div className="mb-1 flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                              <span className="inline-flex items-center gap-1 font-medium text-[var(--text-secondary)]">
                                {log.author !== "user" && (
                                  <Bot className="h-3 w-3 text-emerald-500" />
                                )}
                                {log.author === "user"
                                  ? copy.activity.me
                                  : log.author}
                                {log.progressSnapshot !== null && (
                                  <span className="font-mono-meta text-[var(--text-muted)]">
                                    · {log.progressSnapshot}%
                                  </span>
                                )}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono-meta inline-flex items-center gap-1">
                                  {formatDateTime(log.createdAt, locale)}
                                </span>
                                <button
                                  type="button"
                                  aria-label={copy.common.delete}
                                  disabled={deletingLogIds.has(log.id)}
                                  onClick={() => handleDeleteLog(log.id)}
                                  className="rounded p-1 text-[var(--text-muted)] opacity-75 transition hover:bg-rose-500/10 hover:text-rose-500 disabled:opacity-30 md:opacity-0 md:group-hover:opacity-100"
                                  title={copy.common.delete}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                            <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--text-primary)]">
                              {log.content}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}

              {selectedIdea && (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateIdea(selectedIdea.id, {
                          pinned: !selectedIdea.pinned,
                        })
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                        selectedIdea.pinned
                          ? "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                          : "border-[var(--border-hairline)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      <Pin className="h-3.5 w-3.5" />
                      {selectedIdea.pinned
                        ? isZh
                          ? "已置顶"
                          : "Pinned"
                        : isZh
                          ? "置顶灵感"
                          : "Pin Idea"}
                    </button>

                    {selectedIdea.status === "inbox" && (
                      <button
                        type="button"
                        onClick={async () => {
                          await onPromoteIdea(selectedIdea.id);
                          onClose();
                        }}
                        className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium"
                      >
                        <ArrowUpRight className="h-3.5 w-3.5" />
                        {isZh ? "一键转为 Todo 任务" : "Promote to Todo"}
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[11px] font-medium text-[var(--text-muted)]">
                      {isZh ? "灵感详情（Markdown）" : "Idea Notes (Markdown)"}
                    </label>
                    <textarea
                      rows={9}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      onBlur={() => {
                        if (notes !== selectedIdea.content) {
                          onUpdateIdea(selectedIdea.id, { content: notes });
                        }
                      }}
                      placeholder={
                        isZh
                          ? "继续完善这个灵感..."
                          : "Flesh out this idea..."
                      }
                      className="w-full resize-none rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-3 text-xs leading-relaxed text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
                    />
                  </div>

                  {selectedIdea.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedIdea.tags.map((tag) => (
                        <span
                          key={tag}
                          className="font-mono-meta rounded-md border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
