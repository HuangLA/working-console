"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpDown,
  Check,
  Columns3,
  GripVertical,
  List,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";
import type { CopyBundle } from "@/lib/i18n";
import { getSubtaskStats } from "@/lib/subtask-schedule";
import { getLocalTodayStr, STATUS_META } from "@/lib/utils";
import type {
  Locale,
  ProjectDTO,
  TodoDTO,
  TodoPriority,
  TodoStatus,
} from "@/types/console";
import { PriorityBadge, SourceBadge, StatusBadge } from "../ui/badges";
import { EstimatedDurationBadge } from "../ui/duration-badge";
import { InlineSubtasksPanel, SubtaskCountBadge } from "../ui/subtask-badge";

export type TaskSortKey =
  | "manual"
  | "created_desc"
  | "created_asc"
  | "due_asc"
  | "priority_desc"
  | "updated_desc";

export interface ReorderItemInput {
  id: string;
  sortOrder: number;
  status?: TodoStatus;
}

interface TasksViewProps {
  copy: CopyBundle;
  locale: Locale;
  todos: TodoDTO[];
  projects: ProjectDTO[];
  initialProjectFilter?: string;
  onSelectTodo: (todo: TodoDTO) => void;
  onToggleTodoDone: (todo: TodoDTO) => Promise<void>;
  onToggleSubtask: (todo: TodoDTO, subId: string) => Promise<void>;
  onChangeTodoStatus: (id: string, status: TodoStatus) => Promise<void>;
  onReorderTodos: (
    items: ReorderItemInput[],
    toastMessage?: string
  ) => Promise<void>;
  onOpenCaptureTodo: () => void;
}

const BOARD_COLUMNS: TodoStatus[] = [
  "backlog",
  "todo",
  "in_progress",
  "blocked",
  "done",
];

const PRIORITY_RANK: Record<TodoPriority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

const SORT_STORAGE_KEY = "pwc_tasks_sort";

function sortByManual(list: TodoDTO[]): TodoDTO[] {
  return [...list].sort(
    (a, b) => a.sortOrder - b.sortOrder || b.createdAt - a.createdAt
  );
}

function getDueSortValue(todo: TodoDTO): string {
  if (todo.periodType === "day") {
    return todo.dueDate ? `${todo.dueDate} ${todo.dueTime || "99:99"}` : "";
  }
  if (todo.periodType === "month") {
    return todo.periodKey ? `${todo.periodKey}-32 99:99` : "";
  }
  return todo.periodKey ? `${todo.periodKey}-99-99 99:99` : "";
}

function sortTasks(list: TodoDTO[], sortKey: TaskSortKey): TodoDTO[] {
  if (sortKey === "manual") {
    return sortByManual(list);
  }
  return [...list].sort((a, b) => {
    if (sortKey === "created_desc") {
      return b.createdAt - a.createdAt || a.sortOrder - b.sortOrder;
    }
    if (sortKey === "created_asc") {
      return a.createdAt - b.createdAt || a.sortOrder - b.sortOrder;
    }
    if (sortKey === "updated_desc") {
      return b.updatedAt - a.updatedAt || a.sortOrder - b.sortOrder;
    }
    if (sortKey === "priority_desc") {
      const pDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (pDiff !== 0) return pDiff;
      return a.sortOrder - b.sortOrder || b.createdAt - a.createdAt;
    }
    if (sortKey === "due_asc") {
      const da = getDueSortValue(a);
      const db = getDueSortValue(b);
      if (da && db) {
        const cmp = da.localeCompare(db);
        if (cmp !== 0) return cmp;
      } else if (da && !db) {
        return -1;
      } else if (!da && db) {
        return 1;
      }
      return a.sortOrder - b.sortOrder || b.createdAt - a.createdAt;
    }
    return a.sortOrder - b.sortOrder;
  });
}

function buildReorderDiff(
  nextFull: TodoDTO[],
  statusUpdate?: { id: string; nextStatus: TodoStatus }
): ReorderItemInput[] {
  const result: ReorderItemInput[] = [];
  nextFull.forEach((item, idx) => {
    const nextOrder = (idx + 1) * 1000;
    const isStatusChanged =
      statusUpdate &&
      item.id === statusUpdate.id &&
      item.status !== statusUpdate.nextStatus;
    if (nextOrder !== item.sortOrder || isStatusChanged) {
      result.push({
        id: item.id,
        sortOrder: nextOrder,
        ...(isStatusChanged ? { status: statusUpdate!.nextStatus } : {}),
      });
    }
  });
  return result;
}

export function TasksView({
  copy,
  locale,
  todos,
  projects,
  initialProjectFilter = "all",
  onSelectTodo,
  onToggleTodoDone,
  onToggleSubtask,
  onChangeTodoStatus,
  onReorderTodos,
  onOpenCaptureTodo,
}: TasksViewProps) {
  const [viewMode, setViewMode] = useState<"list" | "board">("list");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [projectFilter, setProjectFilter] = useState<string>(
    initialProjectFilter
  );
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<TaskSortKey>("manual");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  function toggleExpand(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [listDropTarget, setListDropTarget] = useState<{
    id: string;
    position: "before" | "after";
  } | null>(null);
  const [boardDropCol, setBoardDropCol] = useState<TodoStatus | null>(null);
  const [boardCardDrop, setBoardCardDrop] = useState<{
    id: string;
    col: TodoStatus;
    position: "before" | "after";
  } | null>(null);

  const didDragRef = useRef(false);
  const touchDragRef = useRef<{ id: string; mode: "list" | "board" } | null>(
    null
  );

  const todayStr = getLocalTodayStr();

  useEffect(() => {
    const saved = localStorage.getItem(SORT_STORAGE_KEY);
    if (
      saved === "manual" ||
      saved === "created_desc" ||
      saved === "created_asc" ||
      saved === "due_asc" ||
      saved === "priority_desc" ||
      saved === "updated_desc"
    ) {
      setSortKey(saved);
    }
  }, []);

  function updateSortKey(next: TaskSortKey) {
    setSortKey(next);
    localStorage.setItem(SORT_STORAGE_KEY, next);
  }

  const projectMap = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return todos.filter((item) => {
      if (viewMode === "list") {
        if (statusFilter === "open" && item.status === "done") return false;
        if (
          statusFilter !== "all" &&
          statusFilter !== "open" &&
          item.status !== statusFilter
        ) {
          return false;
        }
      }
      if (projectFilter !== "all" && item.projectId !== projectFilter) {
        return false;
      }
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !item.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [todos, viewMode, statusFilter, projectFilter, query]);

  const sortedList = useMemo(
    () => sortTasks(filtered, sortKey),
    [filtered, sortKey]
  );

  const boardManualFiltered = useMemo(
    () => sortByManual(filtered),
    [filtered]
  );

  const t = copy.tasks;

  function clearDragState() {
    setDraggedId(null);
    setListDropTarget(null);
    setBoardDropCol(null);
    setBoardCardDrop(null);
    touchDragRef.current = null;
    setTimeout(() => {
      didDragRef.current = false;
    }, 120);
  }

  function handleSafeSelect(todo: TodoDTO) {
    if (didDragRef.current) return;
    onSelectTodo(todo);
  }

  async function commitListDrop(
    sourceId: string,
    targetId: string,
    position: "before" | "after"
  ) {
    if (!sourceId || sourceId === targetId) return;

    const currentVisible = [...sortedList];
    const fromIdx = currentVisible.findIndex((x) => x.id === sourceId);
    const toIdx = currentVisible.findIndex((x) => x.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;

    const [moved] = currentVisible.splice(fromIdx, 1);
    const adjustedTargetIdx = currentVisible.findIndex(
      (x) => x.id === targetId
    );
    const insertIdx =
      position === "after" ? adjustedTargetIdx + 1 : adjustedTargetIdx;
    currentVisible.splice(insertIdx, 0, moved);

    const visibleIds = new Set(currentVisible.map((x) => x.id));
    const baseManual = sortByManual(todos);
    let cursor = 0;
    const nextFull = baseManual.map((item) =>
      visibleIds.has(item.id) ? currentVisible[cursor++]! : item
    );

    const payload = buildReorderDiff(nextFull);
    const switchedFromSort = sortKey !== "manual";
    if (switchedFromSort) {
      updateSortKey("manual");
    }
    if (payload.length > 0) {
      await onReorderTodos(
        payload,
        switchedFromSort ? t.switchedToManualToast : undefined
      );
    }
  }

  async function commitBoardDrop(
    sourceId: string,
    targetCol: TodoStatus,
    targetCardId: string | null,
    position: "before" | "after" = "after"
  ) {
    const baseManual = sortByManual(todos);
    const sourceTodo = baseManual.find((x) => x.id === sourceId);
    if (!sourceTodo) return;

    if (
      targetCardId &&
      targetCardId === sourceId &&
      sourceTodo.status === targetCol
    ) {
      return;
    }

    const remaining = baseManual.filter((x) => x.id !== sourceId);
    let insertIdx = remaining.length;

    if (targetCardId) {
      const targetIdx = remaining.findIndex((x) => x.id === targetCardId);
      if (targetIdx !== -1) {
        insertIdx = position === "after" ? targetIdx + 1 : targetIdx;
      }
    } else {
      let lastColIdx = -1;
      remaining.forEach((item, idx) => {
        if (item.status === targetCol) {
          lastColIdx = idx;
        }
      });
      if (lastColIdx !== -1) {
        insertIdx = lastColIdx + 1;
      }
    }

    const nextFull = [...remaining];
    nextFull.splice(insertIdx, 0, sourceTodo);

    const payload = buildReorderDiff(nextFull, {
      id: sourceId,
      nextStatus: targetCol,
    });
    if (payload.length > 0) {
      await onReorderTodos(payload);
    }
  }

  function handleTouchPointerMove(e: React.PointerEvent) {
    const active = touchDragRef.current;
    if (!active || e.pointerType !== "touch") return;

    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el) return;

    if (active.mode === "list") {
      const rowEl = el.closest<HTMLElement>("[data-todo-row-id]");
      if (rowEl?.dataset.todoRowId && rowEl.dataset.todoRowId !== active.id) {
        const rect = rowEl.getBoundingClientRect();
        const pos = e.clientY < rect.top + rect.height / 2 ? "before" : "after";
        setListDropTarget({ id: rowEl.dataset.todoRowId, position: pos });
      }
    } else {
      const cardEl = el.closest<HTMLElement>("[data-todo-card-id]");
      const colEl = el.closest<HTMLElement>("[data-board-col]");
      const colStatus = colEl?.dataset.boardCol as TodoStatus | undefined;
      if (colStatus) {
        setBoardDropCol(colStatus);
      }
      if (
        cardEl?.dataset.todoCardId &&
        cardEl.dataset.todoCardId !== active.id &&
        colStatus
      ) {
        const rect = cardEl.getBoundingClientRect();
        const pos = e.clientY < rect.top + rect.height / 2 ? "before" : "after";
        setBoardCardDrop({
          id: cardEl.dataset.todoCardId,
          col: colStatus,
          position: pos,
        });
      } else if (colStatus) {
        setBoardCardDrop(null);
      }
    }
  }

  async function handleTouchPointerEnd(e: React.PointerEvent) {
    const active = touchDragRef.current;
    if (!active || e.pointerType !== "touch") return;

    const currentListTarget = listDropTarget;
    const currentCardDrop = boardCardDrop;
    const currentCol = boardDropCol;
    clearDragState();

    if (active.mode === "list" && currentListTarget) {
      await commitListDrop(
        active.id,
        currentListTarget.id,
        currentListTarget.position
      );
    } else if (active.mode === "board") {
      if (currentCardDrop) {
        await commitBoardDrop(
          active.id,
          currentCardDrop.col,
          currentCardDrop.id,
          currentCardDrop.position
        );
      } else if (currentCol) {
        await commitBoardDrop(active.id, currentCol, null, "after");
      }
    }
  }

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
                  type="button"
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
            type="button"
            onClick={onOpenCaptureTodo}
            className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium"
          >
            <Plus className="h-3.5 w-3.5" /> {copy.common.newTodo}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1 sm:max-w-xs">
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
          <>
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

            <label className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]">
              <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
              <select
                aria-label={t.sortLabel}
                value={sortKey}
                onChange={(e) => updateSortKey(e.target.value as TaskSortKey)}
                className="bg-transparent text-xs text-[var(--text-primary)] outline-none"
              >
                <option value="manual">{t.sortManual}</option>
                <option value="created_desc">{t.sortCreatedDesc}</option>
                <option value="created_asc">{t.sortCreatedAsc}</option>
                <option value="due_asc">{t.sortDueAsc}</option>
                <option value="priority_desc">{t.sortPriorityDesc}</option>
                <option value="updated_desc">{t.sortUpdatedDesc}</option>
              </select>
            </label>
          </>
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
            {sortedList.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--border-hairline)] py-12 text-center text-xs text-[var(--text-muted)]">
                {t.empty}
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
                {sortedList.map((todo) => {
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
                  const isDragging = draggedId === todo.id;
                  const dropPos =
                    listDropTarget?.id === todo.id
                      ? listDropTarget.position
                      : null;

                  return (
                    <div
                      key={todo.id}
                      data-todo-row-id={todo.id}
                      draggable
                      onDragStart={(e) => {
                        didDragRef.current = true;
                        setDraggedId(todo.id);
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", todo.id);
                      }}
                      onDragEnter={(e) => e.preventDefault()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        if (draggedId === todo.id) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const position =
                          e.clientY < rect.top + rect.height / 2
                            ? "before"
                            : "after";
                        setListDropTarget({ id: todo.id, position });
                      }}
                      onDragLeave={(e) => {
                        if (
                          !e.currentTarget.contains(e.relatedTarget as Node)
                        ) {
                          setListDropTarget((prev) =>
                            prev?.id === todo.id ? null : prev
                          );
                        }
                      }}
                      onDrop={async (e) => {
                        e.preventDefault();
                        const sourceId =
                          draggedId || e.dataTransfer.getData("text/plain");
                        const pos = listDropTarget?.position || "after";
                        clearDragState();
                        if (sourceId) {
                          await commitListDrop(sourceId, todo.id, pos);
                        }
                      }}
                      onDragEnd={() => clearDragState()}
                      className={`group relative px-3 py-2.5 transition hover:bg-[var(--bg-hover)] ${
                        isDragging ? "opacity-45" : ""
                      }`}
                    >
                      {dropPos === "before" && (
                        <div className="pointer-events-none absolute top-0 right-0 left-0 z-10 h-0.5 bg-[var(--text-primary)]" />
                      )}
                      {dropPos === "after" && (
                        <div className="pointer-events-none absolute right-0 bottom-0 left-0 z-10 h-0.5 bg-[var(--text-primary)]" />
                      )}

                      <div className="flex items-start gap-2.5">
                        <button
                          type="button"
                          data-ptr-ignore="true"
                          aria-label={t.dragHandleLabel}
                          onClick={(e) => e.stopPropagation()}
                          onPointerDown={(e) => {
                            if (e.pointerType !== "touch") return;
                            e.stopPropagation();
                            didDragRef.current = true;
                            touchDragRef.current = { id: todo.id, mode: "list" };
                            setDraggedId(todo.id);
                            e.currentTarget.setPointerCapture(e.pointerId);
                          }}
                          onPointerMove={handleTouchPointerMove}
                          onPointerUp={handleTouchPointerEnd}
                          onPointerCancel={clearDragState}
                          className="mt-[1px] shrink-0 touch-none cursor-grab rounded p-0.5 text-[var(--text-muted)] opacity-60 transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] group-hover:opacity-100 active:cursor-grabbing"
                        >
                          <GripVertical className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleTodoDone(todo);
                          }}
                          className={`mt-[2px] flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition ${
                            isDone
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : "border-[var(--border-strong)] hover:border-[var(--text-primary)]"
                          }`}
                        >
                          {isDone && <Check className="h-2.5 w-2.5" />}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSafeSelect(todo)}
                          className="flex min-w-0 flex-1 items-start gap-1.5 text-left"
                        >
                          <span
                            className={`min-w-0 text-[13px] leading-snug font-medium break-words ${
                              isDone
                                ? "text-[var(--text-muted)] line-through"
                                : "text-[var(--text-primary)]"
                            }`}
                          >
                            {todo.title}
                          </span>
                          {todo.isToday && (
                            <Sparkles className="mt-[3px] h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                          )}
                        </button>

                        <div className="flex shrink-0 items-center gap-2 pt-[1px]">
                          <SubtaskCountBadge
                            todo={todo}
                            todayStr={todayStr}
                            expanded={expandedIds.has(todo.id)}
                            onToggleExpand={() => toggleExpand(todo.id)}
                          />
                          <EstimatedDurationBadge todo={todo} locale={locale} />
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

                      {expandedIds.has(todo.id) && todo.subtasks.length > 0 && (
                        <InlineSubtasksPanel
                          todo={todo}
                          subtasksToShow={todo.subtasks}
                          todayStr={todayStr}
                          onToggleSubtask={onToggleSubtask}
                          onSelectTodo={handleSafeSelect}
                          className="ml-11"
                        />
                      )}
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
            className="flex gap-3 overflow-x-auto pb-4 xl:grid xl:grid-cols-5 xl:gap-2.5 xl:overflow-visible"
          >
            {BOARD_COLUMNS.map((colStatus) => {
              const meta = STATUS_META[colStatus];
              const colTodos = boardManualFiltered.filter(
                (item) => item.status === colStatus
              );
              const isColHovered = boardDropCol === colStatus;

              return (
                <div
                  key={colStatus}
                  data-board-col={colStatus}
                  onDragEnter={(e) => e.preventDefault()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    if (boardDropCol !== colStatus) {
                      setBoardDropCol(colStatus);
                    }
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                      setBoardDropCol((prev) =>
                        prev === colStatus ? null : prev
                      );
                    }
                  }}
                  onDrop={async (e) => {
                    e.preventDefault();
                    const sourceId =
                      draggedId || e.dataTransfer.getData("text/plain");
                    const cardDrop =
                      boardCardDrop?.col === colStatus ? boardCardDrop : null;
                    clearDragState();
                    if (!sourceId) return;
                    if (cardDrop) {
                      await commitBoardDrop(
                        sourceId,
                        colStatus,
                        cardDrop.id,
                        cardDrop.position
                      );
                    } else {
                      await commitBoardDrop(sourceId, colStatus, null, "after");
                    }
                  }}
                  className={`flex min-h-[240px] min-w-[232px] flex-1 flex-col rounded-lg border p-2.5 transition xl:min-w-0 ${
                    isColHovered
                      ? "border-[var(--border-strong)] bg-[var(--bg-hover)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-sidebar)]"
                  }`}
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

                  <div className="flex-1 space-y-2">
                    {colTodos.length === 0 ? (
                      <div className="flex min-h-[120px] items-center justify-center rounded-md border border-dashed border-[var(--border-hairline)] px-2 text-center text-[11px] text-[var(--text-muted)]">
                        {t.emptyColumn}
                      </div>
                    ) : (
                      colTodos.map((todo) => {
                        const isDragging = draggedId === todo.id;
                        const dropPos =
                          boardCardDrop?.id === todo.id &&
                          boardCardDrop.col === colStatus
                            ? boardCardDrop.position
                            : null;

                        return (
                          <div
                            key={todo.id}
                            data-todo-card-id={todo.id}
                            draggable
                            onDragStart={(e) => {
                              didDragRef.current = true;
                              setDraggedId(todo.id);
                              e.dataTransfer.effectAllowed = "move";
                              e.dataTransfer.setData("text/plain", todo.id);
                            }}
                            onDragEnter={(e) => e.preventDefault()}
                            onDragOver={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              e.dataTransfer.dropEffect = "move";
                              setBoardDropCol(colStatus);
                              if (draggedId === todo.id) return;
                              const rect =
                                e.currentTarget.getBoundingClientRect();
                              const position =
                                e.clientY < rect.top + rect.height / 2
                                  ? "before"
                                  : "after";
                              setBoardCardDrop({
                                id: todo.id,
                                col: colStatus,
                                position,
                              });
                            }}
                            onDrop={async (e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              const sourceId =
                                draggedId ||
                                e.dataTransfer.getData("text/plain");
                              const pos =
                                boardCardDrop?.id === todo.id
                                  ? boardCardDrop.position
                                  : "after";
                              clearDragState();
                              if (sourceId) {
                                await commitBoardDrop(
                                  sourceId,
                                  colStatus,
                                  todo.id,
                                  pos
                                );
                              }
                            }}
                            onDragEnd={() => clearDragState()}
                            onClick={() => handleSafeSelect(todo)}
                            className={`group relative cursor-pointer rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 transition hover:border-[var(--border-strong)] ${
                              isDragging ? "opacity-45" : ""
                            }`}
                          >
                            {dropPos === "before" && (
                              <div className="pointer-events-none absolute -top-1 right-0 left-0 z-10 h-0.5 rounded-full bg-[var(--text-primary)]" />
                            )}
                            {dropPos === "after" && (
                              <div className="pointer-events-none absolute right-0 -bottom-1 left-0 z-10 h-0.5 rounded-full bg-[var(--text-primary)]" />
                            )}

                            <div className="flex items-start justify-between gap-1.5">
                              <div className="min-w-0 text-xs font-medium leading-snug break-words text-[var(--text-primary)]">
                                {todo.title}
                              </div>
                              <button
                                type="button"
                                data-ptr-ignore="true"
                                aria-label={t.dragHandleLabel}
                                onClick={(e) => e.stopPropagation()}
                                onPointerDown={(e) => {
                                  if (e.pointerType !== "touch") return;
                                  e.stopPropagation();
                                  didDragRef.current = true;
                                  touchDragRef.current = {
                                    id: todo.id,
                                    mode: "board",
                                  };
                                  setDraggedId(todo.id);
                                  e.currentTarget.setPointerCapture(
                                    e.pointerId
                                  );
                                }}
                                onPointerMove={handleTouchPointerMove}
                                onPointerUp={handleTouchPointerEnd}
                                onPointerCancel={clearDragState}
                                className="touch-none shrink-0 cursor-grab rounded p-0.5 text-[var(--text-muted)] opacity-60 transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] group-hover:opacity-100 active:cursor-grabbing"
                              >
                                <GripVertical className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              <PriorityBadge
                                priority={todo.priority}
                                copy={copy}
                              />
                              <SubtaskCountBadge
                                todo={todo}
                                todayStr={todayStr}
                              />
                              <EstimatedDurationBadge todo={todo} locale={locale} />
                              <SourceBadge source={todo.source} />
                              {(todo.dueDate ||
                                todo.periodKey ||
                                getSubtaskStats(todo, todayStr).nextDueDate) && (
                                <span className="font-mono-meta text-[10px] text-[var(--text-muted)]">
                                  {todo.dueDate ||
                                    todo.periodKey ||
                                    getSubtaskStats(todo, todayStr).nextDueDate}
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
                                    type="button"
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
                                    type="button"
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
                        );
                      })
                    )}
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
