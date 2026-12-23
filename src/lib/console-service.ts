import crypto from "node:crypto";
import { asc, desc, eq } from "drizzle-orm";
import { getDb, getSqlite } from "./db";
import {
  activityFeed,
  agentAuditLogs,
  apiTokens,
  ideas,
  projects,
  taskLogs,
  todos,
} from "./db/schema";
import {
  getEffectiveTimeForDate,
  getSubtasksForDate,
  getTodoScheduledDates,
  isTodoActiveForToday,
  isTodoOverdue,
  isTodoScheduledOnDate,
} from "./subtask-schedule";
import type {
  ActivityDTO,
  AgentAuditLogDTO,
  ApiTokenDTO,
  EstimatedDurationUnit,
  IdeaDTO,
  IdeaStatus,
  ProjectDTO,
  SchedulePayload,
  Subtask,
  TaskLogDTO,
  TodoDTO,
  TodoPeriodType,
  TodoPriority,
  TodoStatus,
  TokenScope,
} from "@/types/console";

function getLocalTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function normalizePeriodFields(input: {
  periodType?: TodoPeriodType;
  periodKey?: string | null;
  dueDate?: string | null;
  dueTime?: string | null;
}): {
  periodType: TodoPeriodType;
  periodKey: string | null;
  dueDate: string | null;
  dueTime: string | null;
} {
  const todayStr = getLocalTodayStr();
  const periodType: TodoPeriodType = input.periodType || "day";

  if (periodType === "month") {
    const key =
      input.periodKey && /^\d{4}-\d{2}$/.test(input.periodKey)
        ? input.periodKey
        : todayStr.slice(0, 7);
    return {
      periodType: "month",
      periodKey: key,
      dueDate: null,
      dueTime: null,
    };
  }

  if (periodType === "year") {
    const key =
      input.periodKey && /^\d{4}$/.test(input.periodKey)
        ? input.periodKey
        : todayStr.slice(0, 4);
    return {
      periodType: "year",
      periodKey: key,
      dueDate: null,
      dueTime: null,
    };
  }

  const resolvedDueDate =
    input.dueDate ??
    (input.periodKey && /^\d{4}-\d{2}-\d{2}$/.test(input.periodKey)
      ? input.periodKey
      : null);

  return {
    periodType: "day",
    periodKey: resolvedDueDate,
    dueDate: resolvedDueDate,
    dueTime: input.dueTime ?? null,
  };
}

function normalizeEstimatedDuration(
  value: number | null | undefined,
  unit: EstimatedDurationUnit | null | undefined,
  periodType: TodoPeriodType
): {
  estimatedDurationValue: number | null;
  estimatedDurationUnit: EstimatedDurationUnit | null;
} {
  if (periodType === "year") {
    return {
      estimatedDurationValue: null,
      estimatedDurationUnit: null,
    };
  }
  if (value != null && value > 0 && unit) {
    return {
      estimatedDurationValue: Math.round(value),
      estimatedDurationUnit: unit,
    };
  }
  return {
    estimatedDurationValue: null,
    estimatedDurationUnit: null,
  };
}

function genId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}

function safeJsonArray<T>(raw: string, fallback: T[]): T[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

function mapIdeaRow(row: typeof ideas.$inferSelect): IdeaDTO {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    tags: safeJsonArray<string>(row.tags, []),
    status: (row.status as IdeaStatus) || "inbox",
    promotedTodoId: row.promotedTodoId ?? null,
    source: row.source,
    pinned: Boolean(row.pinned),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapTodoRow(
  row: typeof todos.$inferSelect,
  logs?: TaskLogDTO[]
): TodoDTO {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: (row.status as TodoStatus) || "todo",
    priority: (row.priority as TodoPriority) || "medium",
    progress: row.progress,
    projectId: row.projectId ?? null,
    dueDate: row.dueDate ?? null,
    dueTime: row.dueTime ?? null,
    periodType: ((row.periodType as TodoPeriodType) || "day"),
    periodKey: row.periodKey ?? row.dueDate ?? null,
    estimatedDurationValue: row.estimatedDurationValue ?? null,
    estimatedDurationUnit:
      (row.estimatedDurationUnit as EstimatedDurationUnit | null) ?? null,
    isToday: Boolean(row.isToday),
    tags: safeJsonArray<string>(row.tags, []),
    subtasks: safeJsonArray<Subtask>(row.subtasks, []).map((s) => {
      const dueDate = s.dueDate || null;
      return {
        id: s.id,
        title: s.title,
        done: Boolean(s.done),
        dueDate,
        dueTime: dueDate ? (s.dueTime || null) : null,
      };
    }),
    source: row.source,
    sortOrder: row.sortOrder ?? 0,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    completedAt: row.completedAt ?? null,
    ...(logs ? { logs } : {}),
  };
}

function mapLogRow(row: typeof taskLogs.$inferSelect): TaskLogDTO {
  return {
    id: row.id,
    todoId: row.todoId,
    content: row.content,
    progressSnapshot: row.progressSnapshot ?? null,
    author: row.author,
    createdAt: row.createdAt,
  };
}

function mapActivityRow(row: typeof activityFeed.$inferSelect): ActivityDTO {
  return {
    id: row.id,
    actor: row.actor,
    action: row.action,
    entityType: row.entityType as ActivityDTO["entityType"],
    entityId: row.entityId,
    entityTitle: row.entityTitle,
    summary: row.summary,
    createdAt: row.createdAt,
  };
}

export function recordActivity(input: {
  actor: string;
  action: string;
  entityType: "idea" | "todo" | "project";
  entityId: string;
  entityTitle: string;
  summary?: string;
}) {
  const db = getDb();
  db.insert(activityFeed)
    .values({
      id: genId("act"),
      actor: input.actor || "user",
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      entityTitle: input.entityTitle,
      summary: input.summary || "",
      createdAt: Date.now(),
    })
    .run();
}

/* ==================== PROJECTS ==================== */

export function listProjects(): ProjectDTO[] {
  const db = getDb();
  const projectRows = db
    .select()
    .from(projects)
    .orderBy(desc(projects.updatedAt))
    .all();
  const todoRows = db.select().from(todos).all();

  const statsMap = new Map<
    string,
    { total: number; done: number; inProgress: number }
  >();
  for (const t of todoRows) {
    if (!t.projectId) continue;
    const entry = statsMap.get(t.projectId) || {
      total: 0,
      done: 0,
      inProgress: 0,
    };
    entry.total += 1;
    if (t.status === "done") entry.done += 1;
    if (t.status === "in_progress") entry.inProgress += 1;
    statsMap.set(t.projectId, entry);
  }

  return projectRows.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    color: p.color,
    icon: p.icon,
    status: (p.status as "active" | "archived") || "active",
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    stats: statsMap.get(p.id) || { total: 0, done: 0, inProgress: 0 },
  }));
}

export function createProject(
  input: {
    name: string;
    description?: string;
    color?: string;
    icon?: string;
  },
  actor = "user"
): ProjectDTO {
  const db = getDb();
  const now = Date.now();
  const id = genId("proj");
  db.insert(projects)
    .values({
      id,
      name: input.name,
      description: input.description ?? "",
      color: input.color ?? "#6366f1",
      icon: input.icon ?? "folder",
      status: "active",
      createdAt: now,
      updatedAt: now,
    })
    .run();

  recordActivity({
    actor,
    action: "created_project",
    entityType: "project",
    entityId: id,
    entityTitle: input.name,
    summary: "创建了新项目",
  });

  const row = db.select().from(projects).where(eq(projects.id, id)).get()!;
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    color: row.color,
    icon: row.icon,
    status: row.status as "active" | "archived",
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    stats: { total: 0, done: 0, inProgress: 0 },
  };
}

export function updateProject(
  id: string,
  input: Partial<{
    name: string;
    description: string;
    color: string;
    icon: string;
    status: "active" | "archived";
  }>
): ProjectDTO | null {
  const db = getDb();
  const existing = db.select().from(projects).where(eq(projects.id, id)).get();
  if (!existing) return null;

  db.update(projects)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      ...(input.color !== undefined ? { color: input.color } : {}),
      ...(input.icon !== undefined ? { icon: input.icon } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      updatedAt: Date.now(),
    })
    .where(eq(projects.id, id))
    .run();

  return listProjects().find((p) => p.id === id) ?? null;
}

export function deleteProject(id: string): boolean {
  const db = getDb();
  const res = db.delete(projects).where(eq(projects.id, id)).run();
  return res.changes > 0;
}

/* ==================== IDEAS ==================== */

export function listIdeas(filters?: {
  status?: IdeaStatus;
  tag?: string;
  query?: string;
}): IdeaDTO[] {
  const db = getDb();
  const rows = db
    .select()
    .from(ideas)
    .orderBy(desc(ideas.pinned), desc(ideas.updatedAt))
    .all();

  let items = rows.map(mapIdeaRow);
  if (filters?.status) {
    items = items.filter((i) => i.status === filters.status);
  }
  if (filters?.tag) {
    const tagLower = filters.tag.toLowerCase();
    items = items.filter((i) =>
      i.tags.some((t) => t.toLowerCase() === tagLower)
    );
  }
  if (filters?.query) {
    const q = filters.query.toLowerCase();
    items = items.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        i.content.toLowerCase().includes(q) ||
        i.tags.some((t) => t.toLowerCase().includes(q))
    );
  }
  return items;
}

export function createIdea(
  input: {
    title: string;
    content?: string;
    tags?: string[];
    source?: string;
    pinned?: boolean;
  },
  actor = "user"
): IdeaDTO {
  const db = getDb();
  const now = Date.now();
  const id = genId("idea");
  const source = input.source || (actor === "user" ? "web" : actor);

  db.insert(ideas)
    .values({
      id,
      title: input.title,
      content: input.content ?? "",
      tags: JSON.stringify(input.tags ?? []),
      status: "inbox",
      promotedTodoId: null,
      source,
      pinned: input.pinned ? 1 : 0,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  recordActivity({
    actor: source === "web" ? "user" : source,
    action: "created_idea",
    entityType: "idea",
    entityId: id,
    entityTitle: input.title,
    summary: input.tags?.length ? `标签: ${input.tags.join(", ")}` : "新灵感入箱",
  });

  const row = db.select().from(ideas).where(eq(ideas.id, id)).get()!;
  return mapIdeaRow(row);
}

export function updateIdea(
  id: string,
  input: Partial<{
    title: string;
    content: string;
    tags: string[];
    status: IdeaStatus;
    pinned: boolean;
  }>
): IdeaDTO | null {
  const db = getDb();
  const existing = db.select().from(ideas).where(eq(ideas.id, id)).get();
  if (!existing) return null;

  db.update(ideas)
    .set({
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.content !== undefined ? { content: input.content } : {}),
      ...(input.tags !== undefined ? { tags: JSON.stringify(input.tags) } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.pinned !== undefined ? { pinned: input.pinned ? 1 : 0 } : {}),
      updatedAt: Date.now(),
    })
    .where(eq(ideas.id, id))
    .run();

  const updated = db.select().from(ideas).where(eq(ideas.id, id)).get()!;
  return mapIdeaRow(updated);
}

export function deleteIdea(id: string): boolean {
  const db = getDb();
  const res = db.delete(ideas).where(eq(ideas.id, id)).run();
  return res.changes > 0;
}

export function promoteIdeaToTodo(
  ideaId: string,
  options: {
    projectId?: string | null;
    priority?: TodoPriority;
    status?: TodoStatus;
    isToday?: boolean;
    dueDate?: string | null;
    dueTime?: string | null;
  } = {},
  actor = "user"
): { idea: IdeaDTO; todo: TodoDTO } | null {
  const db = getDb();
  const existing = db.select().from(ideas).where(eq(ideas.id, ideaId)).get();
  if (!existing) return null;

  const parsedIdea = mapIdeaRow(existing);
  const createdTodo = createTodo(
    {
      title: parsedIdea.title,
      description: parsedIdea.content,
      tags: parsedIdea.tags,
      projectId: options.projectId ?? null,
      priority: options.priority ?? "medium",
      status: options.status ?? "todo",
      isToday: options.isToday ?? true,
      dueDate: options.dueDate ?? null,
      dueTime: options.dueTime ?? null,
      source: actor === "user" ? parsedIdea.source : actor,
    },
    actor
  );

  db.update(ideas)
    .set({
      status: "promoted",
      promotedTodoId: createdTodo.id,
      updatedAt: Date.now(),
    })
    .where(eq(ideas.id, ideaId))
    .run();

  recordActivity({
    actor,
    action: "promoted_idea",
    entityType: "idea",
    entityId: ideaId,
    entityTitle: parsedIdea.title,
    summary: "灵感已转化为待办任务",
  });

  const updatedIdea = db.select().from(ideas).where(eq(ideas.id, ideaId)).get()!;
  return {
    idea: mapIdeaRow(updatedIdea),
    todo: createdTodo,
  };
}

/* ==================== TODOS & PROGRESS ==================== */

export function listTodos(filters?: {
  status?: TodoStatus;
  priority?: TodoPriority;
  projectId?: string;
  isToday?: boolean;
  periodType?: TodoPeriodType;
  periodKey?: string;
  dueDate?: string;
  query?: string;
  includeLogs?: boolean;
}): TodoDTO[] {
  const db = getDb();
  const rows = db
    .select()
    .from(todos)
    .orderBy(asc(todos.sortOrder), desc(todos.createdAt))
    .all();

  const logsByTodo = new Map<string, TaskLogDTO[]>();
  if (filters?.includeLogs) {
    const allLogs = db
      .select()
      .from(taskLogs)
      .orderBy(desc(taskLogs.createdAt))
      .all();
    for (const l of allLogs) {
      const arr = logsByTodo.get(l.todoId) || [];
      arr.push(mapLogRow(l));
      logsByTodo.set(l.todoId, arr);
    }
  }

  let items = rows.map((r) => mapTodoRow(r, logsByTodo.get(r.id)));

  if (filters?.status) {
    items = items.filter((t) => t.status === filters.status);
  }
  if (filters?.priority) {
    items = items.filter((t) => t.priority === filters.priority);
  }
  if (filters?.projectId) {
    items = items.filter((t) => t.projectId === filters.projectId);
  }
  if (filters?.isToday !== undefined) {
    items = items.filter((t) => t.isToday === filters.isToday);
  }
  if (filters?.periodType) {
    items = items.filter((t) => t.periodType === filters.periodType);
  }
  if (filters?.periodKey) {
    items = items.filter((t) => t.periodKey === filters.periodKey);
  }
  if (filters?.dueDate) {
    items = items.filter((t) => t.dueDate === filters.dueDate);
  }
  if (filters?.query) {
    const q = filters.query.toLowerCase();
    items = items.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.tags.some((tag) => tag.toLowerCase().includes(q))
    );
  }

  return items;
}

export function getTodoById(id: string): TodoDTO | null {
  const db = getDb();
  const row = db.select().from(todos).where(eq(todos.id, id)).get();
  if (!row) return null;
  const logs = db
    .select()
    .from(taskLogs)
    .where(eq(taskLogs.todoId, id))
    .orderBy(desc(taskLogs.createdAt))
    .all()
    .map(mapLogRow);
  return mapTodoRow(row, logs);
}

export function createTodo(
  input: {
    title: string;
    description?: string;
    status?: TodoStatus;
    priority?: TodoPriority;
    progress?: number;
    projectId?: string | null;
    dueDate?: string | null;
    dueTime?: string | null;
    periodType?: TodoPeriodType;
    periodKey?: string | null;
    estimatedDurationValue?: number | null;
    estimatedDurationUnit?: EstimatedDurationUnit | null;
    isToday?: boolean;
    tags?: string[];
    subtasks?: Subtask[];
    source?: string;
  },
  actor = "user"
): TodoDTO {
  const db = getDb();
  const now = Date.now();
  const id = genId("todo");
  const status = input.status ?? "todo";
  const computedSubtaskProgress =
    input.subtasks && input.subtasks.length > 0
      ? Math.round(
          (input.subtasks.filter((s) => s.done).length / input.subtasks.length) *
            100
        )
      : null;
  const progress =
    input.progress ??
    computedSubtaskProgress ??
    (status === "done" ? 100 : status === "in_progress" ? 20 : 0);
  const source = input.source || (actor === "user" ? "web" : actor);

  const normalized = normalizePeriodFields({
    periodType: input.periodType,
    periodKey: input.periodKey,
    dueDate: input.dueDate,
    dueTime: input.dueTime,
  });

  const duration = normalizeEstimatedDuration(
    input.estimatedDurationValue,
    input.estimatedDurationUnit,
    normalized.periodType
  );

  const minRow = getSqlite()
    .prepare("SELECT MIN(sort_order) AS min_order FROM todos")
    .get() as { min_order: number | null } | undefined;
  const sortOrder = minRow?.min_order != null ? minRow.min_order - 1000 : 1000;

  db.insert(todos)
    .values({
      id,
      title: input.title,
      description: input.description ?? "",
      status,
      priority: input.priority ?? "medium",
      progress,
      projectId: input.projectId ?? null,
      dueDate: normalized.dueDate,
      dueTime: normalized.dueTime,
      periodType: normalized.periodType,
      periodKey: normalized.periodKey,
      estimatedDurationValue: duration.estimatedDurationValue,
      estimatedDurationUnit: duration.estimatedDurationUnit,
      isToday: input.isToday ? 1 : 0,
      tags: JSON.stringify(input.tags ?? []),
      subtasks: JSON.stringify(input.subtasks ?? []),
      source,
      sortOrder,
      createdAt: now,
      updatedAt: now,
      completedAt: status === "done" ? now : null,
    })
    .run();

  recordActivity({
    actor: source === "web" ? "user" : source,
    action: "created_todo",
    entityType: "todo",
    entityId: id,
    entityTitle: input.title,
    summary:
      normalized.periodType === "month"
        ? `月度目标 ${normalized.periodKey}`
        : normalized.periodType === "year"
          ? `年度规划 ${normalized.periodKey}`
          : normalized.dueDate
            ? `日程 ${normalized.dueDate}${normalized.dueTime ? ` ${normalized.dueTime}` : ""}`
            : input.isToday
              ? "加入今日聚焦"
              : "新建任务",
  });

  return getTodoById(id)!;
}

export function updateTodo(
  id: string,
  input: Partial<{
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
    tags: string[];
    subtasks: Subtask[];
    logNote: string;
    source: string;
  }>,
  actor = "user"
): TodoDTO | null {
  const db = getDb();
  const existing = db.select().from(todos).where(eq(todos.id, id)).get();
  if (!existing) return null;

  const now = Date.now();
  const hasIncompleteSubtask =
    input.subtasks !== undefined && input.subtasks.some((s) => !s.done);
  const autoReopened =
    input.status === undefined &&
    existing.status === "done" &&
    hasIncompleteSubtask;
  const nextStatus: TodoStatus = autoReopened
    ? "in_progress"
    : input.status ?? (existing.status as TodoStatus);

  // Compute progress cleanly if subtasks changed or status became done
  let nextProgress =
    input.progress !== undefined ? input.progress : existing.progress;

  if (input.subtasks && input.progress === undefined && input.subtasks.length > 0) {
    const doneCount = input.subtasks.filter((s) => s.done).length;
    nextProgress = Math.round((doneCount / input.subtasks.length) * 100);
  }

  if (input.status === "done" && input.progress === undefined) {
    nextProgress = 100;
  } else if (
    existing.status === "done" &&
    input.status &&
    input.status !== "done" &&
    input.progress === undefined &&
    !input.subtasks &&
    existing.progress === 100
  ) {
    nextProgress = 50;
  }

  const completedAt =
    nextStatus === "done"
      ? existing.completedAt ?? now
      : null;

  const nextPeriodType =
    input.periodType ?? ((existing.periodType as TodoPeriodType) || "day");
  const nextDueDate =
    input.dueDate !== undefined ? input.dueDate : existing.dueDate;
  const nextDueTime =
    input.dueTime !== undefined
      ? input.dueTime
      : nextPeriodType === "day" && input.dueDate === null
        ? null
        : existing.dueTime;
  const nextPeriodKey =
    input.periodKey !== undefined
      ? input.periodKey
      : nextPeriodType === "day" && input.dueDate !== undefined
        ? input.dueDate
        : existing.periodKey;

  const normalized = normalizePeriodFields({
    periodType: nextPeriodType,
    periodKey: nextPeriodKey,
    dueDate: nextDueDate,
    dueTime: nextDueTime,
  });

  const durationInputValue =
    input.estimatedDurationValue !== undefined
      ? input.estimatedDurationValue
      : existing.estimatedDurationValue;
  const durationInputUnit =
    input.estimatedDurationUnit !== undefined
      ? input.estimatedDurationUnit
      : (existing.estimatedDurationUnit as EstimatedDurationUnit | null);
  const clearingDuration =
    input.estimatedDurationValue === null || input.estimatedDurationUnit === null;
  const duration = clearingDuration
    ? { estimatedDurationValue: null, estimatedDurationUnit: null }
    : normalizeEstimatedDuration(
        durationInputValue,
        durationInputUnit,
        normalized.periodType
      );

  db.update(todos)
    .set({
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      status: nextStatus,
      ...(input.priority !== undefined ? { priority: input.priority } : {}),
      progress: Math.max(0, Math.min(100, nextProgress)),
      ...(input.projectId !== undefined ? { projectId: input.projectId } : {}),
      dueDate: normalized.dueDate,
      dueTime: normalized.dueTime,
      periodType: normalized.periodType,
      periodKey: normalized.periodKey,
      estimatedDurationValue: duration.estimatedDurationValue,
      estimatedDurationUnit: duration.estimatedDurationUnit,
      ...(input.isToday !== undefined
        ? { isToday: input.isToday ? 1 : 0 }
        : {}),
      ...(input.tags !== undefined ? { tags: JSON.stringify(input.tags) } : {}),
      ...(input.subtasks !== undefined
        ? { subtasks: JSON.stringify(input.subtasks) }
        : {}),
      updatedAt: now,
      completedAt,
    })
    .where(eq(todos.id, id))
    .run();

  const resolvedActor =
    input.source && input.source !== "web" ? input.source : actor;
  const nextTitle = input.title ?? existing.title;

  if (input.logNote?.trim()) {
    db.insert(taskLogs)
      .values({
        id: genId("log"),
        todoId: id,
        content: input.logNote.trim(),
        progressSnapshot: nextProgress,
        author: resolvedActor,
        createdAt: now,
      })
      .run();
  }

  if (nextStatus === "done" && existing.status !== "done") {
    recordActivity({
      actor: resolvedActor,
      action: "completed_todo",
      entityType: "todo",
      entityId: id,
      entityTitle: nextTitle,
      summary: "任务已完成",
    });
  } else if (
    autoReopened ||
    input.status !== undefined ||
    input.progress !== undefined ||
    input.subtasks !== undefined ||
    input.logNote
  ) {
    const subtaskSummary =
      input.subtasks !== undefined
        ? `子任务 ${input.subtasks.filter((s) => s.done).length}/${input.subtasks.length} · 进度 ${nextProgress}%`
        : null;
    recordActivity({
      actor: resolvedActor,
      action: "updated_todo",
      entityType: "todo",
      entityId: id,
      entityTitle: nextTitle,
      summary:
        input.logNote?.trim() ||
        (autoReopened
          ? `包含未完成子任务，已自动回退为进行中 · 进度 ${nextProgress}%`
          : subtaskSummary || `状态: ${nextStatus} · 进度 ${nextProgress}%`),
    });
  }

  return getTodoById(id);
}

export function reorderTodos(
  items: Array<{ id: string; sortOrder: number; status?: TodoStatus }>,
  actor = "user"
): TodoDTO[] {
  const sqlite = getSqlite();
  const now = Date.now();
  const selectExisting = sqlite.prepare(
    "SELECT id, title, status, progress FROM todos WHERE id = ?"
  );
  const updateSortOnly = sqlite.prepare(
    "UPDATE todos SET sort_order = ? WHERE id = ?"
  );
  const updateWithStatus = sqlite.prepare(
    "UPDATE todos SET status = ?, progress = ?, completed_at = ?, sort_order = ?, updated_at = ? WHERE id = ?"
  );

  const statusChanges: Array<{
    id: string;
    title: string;
    nextStatus: TodoStatus;
  }> = [];

  const tx = sqlite.transaction(
    (batch: Array<{ id: string; sortOrder: number; status?: TodoStatus }>) => {
      for (const item of batch) {
        const existing = selectExisting.get(item.id) as
          | {
              id: string;
              title: string;
              status: TodoStatus;
              progress: number;
            }
          | undefined;
        if (!existing) continue;

        if (item.status !== undefined && item.status !== existing.status) {
          let nextProgress = existing.progress;
          if (item.status === "done") {
            nextProgress = 100;
          } else if (existing.status === "done" && existing.progress === 100) {
            nextProgress = 50;
          }
          const completedAt = item.status === "done" ? now : null;
          updateWithStatus.run(
            item.status,
            nextProgress,
            completedAt,
            item.sortOrder,
            now,
            item.id
          );
          statusChanges.push({
            id: existing.id,
            title: existing.title,
            nextStatus: item.status,
          });
        } else {
          updateSortOnly.run(item.sortOrder, item.id);
        }
      }
    }
  );

  tx(items);

  for (const ch of statusChanges) {
    recordActivity({
      actor: actor === "web" ? "user" : actor,
      action: ch.nextStatus === "done" ? "completed_todo" : "updated_todo",
      entityType: "todo",
      entityId: ch.id,
      entityTitle: ch.title,
      summary:
        ch.nextStatus === "done"
          ? "任务已完成"
          : `状态更新为 ${ch.nextStatus}`,
    });
  }

  return listTodos({ includeLogs: true });
}

const LOG_IDEMPOTENCY_TTL_MS = 10 * 60 * 1000;
const DUPLICATE_LOG_WINDOW_MS = 15_000;
const recentLogRequests = new Map<
  string,
  { todoId: string; logId: string; ts: number }
>();

function pruneRecentLogRequests(now: number) {
  for (const [key, entry] of recentLogRequests) {
    if (now - entry.ts > LOG_IDEMPOTENCY_TTL_MS) {
      recentLogRequests.delete(key);
    }
  }
  while (recentLogRequests.size > 500) {
    const firstKey = recentLogRequests.keys().next().value;
    if (!firstKey) break;
    recentLogRequests.delete(firstKey);
  }
}

export function addTaskLog(
  todoId: string,
  input: {
    content: string;
    progress?: number;
    status?: TodoStatus;
    author?: string;
    clientRequestId?: string;
  },
  actor = "user"
): { todo: TodoDTO; log: TaskLogDTO; deduplicated?: boolean } | null {
  const db = getDb();
  const existing = db.select().from(todos).where(eq(todos.id, todoId)).get();
  if (!existing) return null;

  const now = Date.now();
  pruneRecentLogRequests(now);

  const trimmedContent = input.content.trim();
  const resolvedAuthor = input.author || actor;

  // 1. Idempotency key check (handles retries / rapid duplicate clicks)
  if (input.clientRequestId) {
    const cacheKey = `${todoId}:${input.clientRequestId}`;
    const cached = recentLogRequests.get(cacheKey);
    if (cached) {
      const cachedRow = db
        .select()
        .from(taskLogs)
        .where(eq(taskLogs.id, cached.logId))
        .get();
      if (cachedRow) {
        return {
          todo: getTodoById(todoId)!,
          log: mapLogRow(cachedRow),
          deduplicated: true,
        };
      }
    }
  }

  // 2. Short-window exact duplicate guard (prevents accidental multi-submit under lag)
  const latestRow = db
    .select()
    .from(taskLogs)
    .where(eq(taskLogs.todoId, todoId))
    .orderBy(desc(taskLogs.createdAt))
    .limit(1)
    .get();
  if (
    latestRow &&
    latestRow.content === trimmedContent &&
    latestRow.author === resolvedAuthor &&
    now - latestRow.createdAt < DUPLICATE_LOG_WINDOW_MS
  ) {
    if (input.clientRequestId) {
      recentLogRequests.set(`${todoId}:${input.clientRequestId}`, {
        todoId,
        logId: latestRow.id,
        ts: now,
      });
    }
    return {
      todo: getTodoById(todoId)!,
      log: mapLogRow(latestRow),
      deduplicated: true,
    };
  }

  const logId = genId("log");
  const nextProgress =
    input.progress !== undefined ? input.progress : existing.progress;
  const nextStatus =
    input.status ??
    (nextProgress === 100
      ? "done"
      : existing.status === "backlog" || existing.status === "todo"
        ? nextProgress > 0
          ? "in_progress"
          : (existing.status as TodoStatus)
        : (existing.status as TodoStatus));

  db.insert(taskLogs)
    .values({
      id: logId,
      todoId,
      content: trimmedContent,
      progressSnapshot: nextProgress,
      author: resolvedAuthor,
      createdAt: now,
    })
    .run();

  if (input.clientRequestId) {
    recentLogRequests.set(`${todoId}:${input.clientRequestId}`, {
      todoId,
      logId,
      ts: now,
    });
  }

  db.update(todos)
    .set({
      progress: Math.max(0, Math.min(100, nextProgress)),
      status: nextStatus,
      updatedAt: now,
      completedAt: nextStatus === "done" ? existing.completedAt ?? now : null,
    })
    .where(eq(todos.id, todoId))
    .run();

  recordActivity({
    actor: resolvedAuthor,
    action: "logged_progress",
    entityType: "todo",
    entityId: todoId,
    entityTitle: existing.title,
    summary: `${trimmedContent} (${nextProgress}%)`,
  });

  const logRow = db.select().from(taskLogs).where(eq(taskLogs.id, logId)).get()!;
  return {
    todo: getTodoById(todoId)!,
    log: mapLogRow(logRow),
    deduplicated: false,
  };
}

export function deleteTaskLog(todoId: string, logId: string): TodoDTO | null {
  const sqlite = getSqlite();
  const existingTodo = sqlite
    .prepare("SELECT id FROM todos WHERE id = ?")
    .get(todoId) as { id: string } | undefined;
  if (!existingTodo) return null;

  const info = sqlite
    .prepare("DELETE FROM task_logs WHERE id = ? AND todo_id = ?")
    .run(logId, todoId);
  if (info.changes === 0) return null;

  return getTodoById(todoId);
}

export function deleteTodo(id: string): boolean {
  const db = getDb();
  const res = db.delete(todos).where(eq(todos.id, id)).run();
  return res.changes > 0;
}

/* ==================== ACTIVITY & CONTEXT ==================== */

export function listActivity(limit = 60): ActivityDTO[] {
  const db = getDb();
  return db
    .select()
    .from(activityFeed)
    .orderBy(desc(activityFeed.createdAt))
    .limit(limit)
    .all()
    .map(mapActivityRow);
}

function sortByDateEffectiveTime(items: TodoDTO[], dateStr: string): TodoDTO[] {
  return [...items].sort((a, b) => {
    const ta = getEffectiveTimeForDate(a, dateStr);
    const tb = getEffectiveTimeForDate(b, dateStr);
    if (ta && tb) return ta.localeCompare(tb);
    if (ta) return -1;
    if (tb) return 1;
    return b.updatedAt - a.updatedAt;
  });
}

export function getSchedule(
  mode: "day" | "month" | "year",
  key?: string
): SchedulePayload {
  const today = getLocalTodayStr();
  const allTodos = listTodos({ includeLogs: true });

  if (mode === "month") {
    const resolvedKey =
      key && /^\d{4}-\d{2}$/.test(key) ? key : today.slice(0, 7);
    const yearKey = resolvedKey.slice(0, 4);
    const monthGoals = allTodos.filter(
      (t) => t.periodType === "month" && t.periodKey === resolvedKey
    );
    const yearGoals = allTodos.filter(
      (t) => t.periodType === "year" && t.periodKey === yearKey
    );

    const todosByDate: Record<string, TodoDTO[]> = {};
    for (const t of allTodos) {
      for (const dateStr of getTodoScheduledDates(t)) {
        if (!dateStr.startsWith(resolvedKey)) continue;
        const arr = todosByDate[dateStr] || [];
        if (!arr.some((existing) => existing.id === t.id)) {
          arr.push(t);
          todosByDate[dateStr] = arr;
        }
      }
    }
    for (const d of Object.keys(todosByDate)) {
      todosByDate[d] = sortByDateEffectiveTime(todosByDate[d]!, d);
    }

    return {
      mode: "month",
      key: resolvedKey,
      today,
      monthGoals,
      yearGoals,
      todosByDate,
    };
  }

  if (mode === "year") {
    const resolvedKey = key && /^\d{4}$/.test(key) ? key : today.slice(0, 4);
    const yearGoals = allTodos.filter(
      (t) => t.periodType === "year" && t.periodKey === resolvedKey
    );
    const monthGoalsByMonth: Record<string, TodoDTO[]> = {};
    const dailyCounts: Record<string, { total: number; done: number }> = {};

    for (const t of allTodos) {
      if (
        t.periodType === "month" &&
        t.periodKey &&
        t.periodKey.startsWith(resolvedKey)
      ) {
        const arr = monthGoalsByMonth[t.periodKey] || [];
        arr.push(t);
        monthGoalsByMonth[t.periodKey] = arr;
      }
      for (const dateStr of getTodoScheduledDates(t)) {
        if (!dateStr.startsWith(resolvedKey)) continue;
        const cur = dailyCounts[dateStr] || { total: 0, done: 0 };
        cur.total += 1;
        const dateSubs = getSubtasksForDate(t, dateStr);
        const doneForDate =
          t.status === "done" ||
          (t.dueDate !== dateStr &&
            dateSubs.length > 0 &&
            dateSubs.every((s) => s.done));
        if (doneForDate) cur.done += 1;
        dailyCounts[dateStr] = cur;
      }
    }

    return {
      mode: "year",
      key: resolvedKey,
      today,
      yearGoals,
      monthGoalsByMonth,
      dailyCounts,
    };
  }

  const resolvedKey =
    key && /^\d{4}-\d{2}-\d{2}$/.test(key) ? key : today;
  const monthKey = resolvedKey.slice(0, 7);
  const yearKey = resolvedKey.slice(0, 4);

  const dayTodos = sortByDateEffectiveTime(
    allTodos.filter(
      (t) =>
        isTodoScheduledOnDate(t, resolvedKey) ||
        (resolvedKey === today &&
          t.periodType === "day" &&
          t.isToday &&
          !t.dueDate)
    ),
    resolvedKey
  );
  const overdueTodos = allTodos.filter((t) => isTodoOverdue(t, today));
  const monthGoals = allTodos.filter(
    (t) => t.periodType === "month" && t.periodKey === monthKey
  );
  const yearGoals = allTodos.filter(
    (t) => t.periodType === "year" && t.periodKey === yearKey
  );

  return {
    mode: "day",
    key: resolvedKey,
    today,
    dayTodos,
    overdueTodos,
    monthGoals,
    yearGoals,
  };
}

export function getAgentContextSummary() {
  const today = getLocalTodayStr();
  const monthKey = today.slice(0, 7);
  const yearKey = today.slice(0, 4);

  const allTodos = listTodos({ includeLogs: false });
  const inboxIdeas = listIdeas({ status: "inbox" });
  const allProjects = listProjects();
  const recentActivity = listActivity(15);

  const todayTodos = sortByDateEffectiveTime(
    allTodos.filter(
      (t) => t.status !== "done" && isTodoActiveForToday(t, today)
    ),
    today
  );
  const overdueTodos = allTodos.filter((t) => isTodoOverdue(t, today));
  const currentMonthGoals = allTodos.filter(
    (t) => t.periodType === "month" && t.periodKey === monthKey
  );
  const currentYearGoals = allTodos.filter(
    (t) => t.periodType === "year" && t.periodKey === yearKey
  );
  const inProgress = allTodos.filter((t) => t.status === "in_progress");
  const openTodos = allTodos.filter((t) => t.status !== "done");
  const completedRecently = allTodos
    .filter((t) => t.status === "done")
    .slice(0, 10);

  return {
    generatedAt: new Date().toISOString(),
    today,
    stats: {
      todayOpenCount: todayTodos.length,
      overdueCount: overdueTodos.length,
      inProgressCount: inProgress.length,
      openTodosCount: openTodos.length,
      inboxIdeasCount: inboxIdeas.length,
      activeProjectsCount: allProjects.filter((p) => p.status === "active")
        .length,
      monthGoalsCount: currentMonthGoals.length,
      yearGoalsCount: currentYearGoals.length,
    },
    todayTodos,
    overdueTodos,
    currentMonthGoals,
    currentYearGoals,
    inProgress,
    inboxIdeas: inboxIdeas.slice(0, 20),
    projects: allProjects.filter((p) => p.status === "active"),
    completedRecently,
    recentActivity,
  };
}

/* ==================== API TOKENS & AUDIT LOGS ==================== */

export function listApiTokens(): ApiTokenDTO[] {
  const db = getDb();
  return db
    .select()
    .from(apiTokens)
    .orderBy(desc(apiTokens.createdAt))
    .all()
    .map((t) => ({
      id: t.id,
      name: t.name,
      agentName: t.agentName,
      scope: (t.scope as TokenScope) || "write",
      tokenPrefix: t.tokenPrefix,
      allowedIps: t.allowedIps || "",
      expiresAt: t.expiresAt ?? null,
      lastUsedAt: t.lastUsedAt ?? null,
      createdAt: t.createdAt,
    }));
}

export function insertApiToken(input: {
  name: string;
  agentName: string;
  scope: TokenScope;
  tokenPrefix: string;
  tokenHash: string;
  allowedIps?: string;
  expiresAt?: number | null;
}): ApiTokenDTO {
  const db = getDb();
  const id = genId("tok");
  const now = Date.now();
  db.insert(apiTokens)
    .values({
      id,
      name: input.name,
      agentName: input.agentName,
      scope: input.scope,
      tokenPrefix: input.tokenPrefix,
      tokenHash: input.tokenHash,
      allowedIps: input.allowedIps || "",
      expiresAt: input.expiresAt ?? null,
      lastUsedAt: null,
      createdAt: now,
    })
    .run();

  return {
    id,
    name: input.name,
    agentName: input.agentName,
    scope: input.scope,
    tokenPrefix: input.tokenPrefix,
    allowedIps: input.allowedIps || "",
    expiresAt: input.expiresAt ?? null,
    lastUsedAt: null,
    createdAt: now,
  };
}

export function revokeApiToken(id: string): boolean {
  const db = getDb();
  const res = db.delete(apiTokens).where(eq(apiTokens.id, id)).run();
  return res.changes > 0;
}

export function recordAgentAudit(input: {
  tokenId: string | null;
  actor: string;
  method: string;
  target: string;
  clientIp: string;
  statusCode: number;
}): void {
  const db = getDb();
  db.insert(agentAuditLogs)
    .values({
      id: genId("aud"),
      tokenId: input.tokenId,
      actor: input.actor || "unknown",
      method: input.method,
      target: input.target,
      clientIp: input.clientIp || "unknown",
      statusCode: input.statusCode,
      createdAt: Date.now(),
    })
    .run();
}

export function listAgentAuditLogs(limit = 40): AgentAuditLogDTO[] {
  const db = getDb();
  return db
    .select()
    .from(agentAuditLogs)
    .orderBy(desc(agentAuditLogs.createdAt))
    .limit(limit)
    .all()
    .map((row) => ({
      id: row.id,
      tokenId: row.tokenId ?? null,
      actor: row.actor,
      method: row.method,
      target: row.target,
      clientIp: row.clientIp,
      statusCode: row.statusCode,
      createdAt: row.createdAt,
    }));
}
