import crypto from "node:crypto";
import { z } from "zod";
import { NextResponse } from "next/server";

export const todoStatusSchema = z.enum([
  "backlog",
  "todo",
  "in_progress",
  "blocked",
  "done",
]);

export const todoPrioritySchema = z.enum(["urgent", "high", "medium", "low"]);

export const todoPeriodTypeSchema = z.enum(["day", "month", "year"]);

export const estimatedDurationUnitSchema = z.enum([
  "minute",
  "hour",
  "day",
  "week",
  "month",
]);

const optionalDurationValueSchema = z
  .number()
  .int()
  .min(0)
  .max(999)
  .transform((v) => (v === 0 ? null : v))
  .nullable()
  .optional();

const optionalDurationUnitSchema = z
  .union([z.literal(""), estimatedDurationUnitSchema])
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

export const ideaStatusSchema = z.enum(["inbox", "promoted", "archived"]);

const optionalDateSchema = z
  .union([
    z.literal(""),
    z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD"),
  ])
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

const optionalTimeSchema = z
  .union([
    z.literal(""),
    z.string().regex(/^\d{2}:\d{2}$/, "Expected HH:mm"),
  ])
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

const optionalPeriodKeySchema = z
  .string()
  .trim()
  .max(16)
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

const optionalProjectIdSchema = z
  .string()
  .trim()
  .max(80)
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

export const subtaskSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .optional()
      .transform((v) => v || `sub_${crypto.randomBytes(4).toString("hex")}`),
    title: z.string().trim().min(1).max(300),
    done: z.boolean().optional().default(false),
    dueDate: optionalDateSchema,
    dueTime: optionalTimeSchema,
  })
  .transform((s) => {
    const dueDate = s.dueDate ?? null;
    return {
      ...s,
      dueDate,
      dueTime: dueDate ? (s.dueTime ?? null) : null,
    };
  });

export const createIdeaSchema = z.object({
  title: z.string().trim().min(1).max(300),
  content: z.string().max(20000).optional().default(""),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional().default([]),
  source: z.string().trim().min(1).max(60).optional(),
  pinned: z.boolean().optional().default(false),
});

export const updateIdeaSchema = z.object({
  title: z.string().trim().min(1).max(300).optional(),
  content: z.string().max(20000).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  status: ideaStatusSchema.optional(),
  pinned: z.boolean().optional(),
});

export const promoteIdeaSchema = z.object({
  projectId: optionalProjectIdSchema,
  priority: todoPrioritySchema.optional().default("medium"),
  status: todoStatusSchema.optional().default("todo"),
  isToday: z.boolean().optional().default(true),
  dueDate: optionalDateSchema,
  dueTime: optionalTimeSchema,
});

export const createTodoSchema = z.object({
  title: z.string().trim().min(1).max(300),
  description: z.string().max(20000).optional().default(""),
  status: todoStatusSchema.optional().default("todo"),
  priority: todoPrioritySchema.optional().default("medium"),
  progress: z.number().int().min(0).max(100).optional(),
  projectId: optionalProjectIdSchema.default(null),
  dueDate: optionalDateSchema.default(null),
  dueTime: optionalTimeSchema.default(null),
  periodType: todoPeriodTypeSchema.optional().default("day"),
  periodKey: optionalPeriodKeySchema.default(null),
  estimatedDurationValue: optionalDurationValueSchema.default(null),
  estimatedDurationUnit: optionalDurationUnitSchema.default(null),
  isToday: z.boolean().optional().default(false),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional().default([]),
  subtasks: z.array(subtaskSchema).max(50).optional().default([]),
  source: z.string().trim().min(1).max(60).optional(),
});

export const updateTodoSchema = z.object({
  title: z.string().trim().min(1).max(300).optional(),
  description: z.string().max(20000).optional(),
  status: todoStatusSchema.optional(),
  priority: todoPrioritySchema.optional(),
  progress: z.number().int().min(0).max(100).optional(),
  projectId: optionalProjectIdSchema,
  dueDate: optionalDateSchema,
  dueTime: optionalTimeSchema,
  periodType: todoPeriodTypeSchema.optional(),
  periodKey: optionalPeriodKeySchema,
  estimatedDurationValue: optionalDurationValueSchema,
  estimatedDurationUnit: optionalDurationUnitSchema,
  isToday: z.boolean().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  subtasks: z.array(subtaskSchema).max(50).optional(),
  logNote: z.string().trim().max(2000).optional(),
  source: z.string().trim().min(1).max(60).optional(),
});

export const addTaskLogSchema = z.object({
  content: z.string().trim().min(1).max(10000),
  progress: z.number().int().min(0).max(100).optional(),
  status: todoStatusSchema.optional(),
  author: z.string().trim().min(1).max(60).optional(),
  clientRequestId: z.string().trim().min(1).max(80).optional(),
});

export const createProjectSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().max(2000).optional().default(""),
  color: z.string().trim().min(4).max(20).optional().default("#6366f1"),
  icon: z.string().trim().min(1).max(40).optional().default("folder"),
});

export const updateProjectSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().max(2000).optional(),
  color: z.string().trim().min(4).max(20).optional(),
  icon: z.string().trim().min(1).max(40).optional(),
  status: z.enum(["active", "archived"]).optional(),
});

export const createTokenSchema = z.object({
  name: z.string().trim().min(1).max(80),
  agentName: z.string().trim().min(1).max(40).optional().default("agent"),
  scope: z.enum(["read", "write"]).optional().default("write"),
  allowedIps: z.string().trim().max(500).optional().default(""),
  expiresInDays: z.number().int().min(1).max(3650).nullable().optional(),
});

export const reorderTodosSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        sortOrder: z.number().int(),
        status: todoStatusSchema.optional(),
      })
    )
    .min(1)
    .max(500),
});

export function apiError(message: string, status = 400, details?: unknown) {
  return NextResponse.json(
    { ok: false, error: message, ...(details ? { details } : {}) },
    { status }
  );
}

export function apiOk<T>(data: T, status = 200) {
  return NextResponse.json({ ok: true, data }, { status });
}
