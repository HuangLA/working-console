import { z } from "zod";
import {
  addTaskLog,
  createIdea,
  createProject,
  createTodo,
  deleteIdea,
  deleteProject,
  deleteTaskLog,
  deleteTodo,
  getAgentContextSummary,
  getSchedule,
  getTodoById,
  listIdeas,
  listProjects,
  listTodos,
  promoteIdeaToTodo,
  reorderTodos,
  updateIdea,
  updateProject,
  updateTodo,
} from "./console-service";
import {
  addTaskLogSchema,
  createIdeaSchema,
  createProjectSchema,
  createTodoSchema,
  ideaStatusSchema,
  promoteIdeaSchema,
  reorderTodosSchema,
  todoPeriodTypeSchema,
  todoPrioritySchema,
  todoStatusSchema,
  updateIdeaSchema,
  updateProjectSchema,
  updateTodoSchema,
} from "./validation";
import type { TokenScope } from "@/types/console";
import { MCP_READ_ONLY_TOOL_NAMES } from "./mcp-catalog";

export interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

const READ_ONLY_TOOLS = new Set<string>(MCP_READ_ONLY_TOOL_NAMES);

const idArgSchema = z.object({
  id: z.string().trim().min(1).max(80),
});

const deleteTaskLogArgsSchema = z.object({
  todoId: z.string().trim().min(1).max(80),
  logId: z.string().trim().min(1).max(80),
});

const listIdeasArgsSchema = z.object({
  status: ideaStatusSchema.optional(),
  tag: z.string().trim().max(60).optional(),
  query: z.string().trim().max(200).optional(),
});

const updateIdeaArgsSchema = updateIdeaSchema.extend({
  id: z.string().trim().min(1).max(80),
});

const listTodosArgsSchema = z.object({
  status: todoStatusSchema.optional(),
  priority: todoPrioritySchema.optional(),
  isToday: z.boolean().optional(),
  periodType: todoPeriodTypeSchema.optional(),
  periodKey: z.string().trim().max(16).optional(),
  dueDate: z.string().trim().max(16).optional(),
  projectId: z.string().trim().max(80).optional(),
  query: z.string().trim().max(200).optional(),
});

const getScheduleArgsSchema = z.object({
  mode: z.enum(["day", "month", "year"]).optional().default("day"),
  key: z.string().trim().max(16).optional(),
});

const promoteArgsSchema = promoteIdeaSchema.extend({
  ideaId: z.string().trim().min(1).max(80),
});

const updateTodoArgsSchema = updateTodoSchema.extend({
  id: z.string().trim().min(1).max(80),
});

const logProgressArgsSchema = addTaskLogSchema.extend({
  todoId: z.string().trim().min(1).max(80),
});

const updateProjectArgsSchema = updateProjectSchema.extend({
  id: z.string().trim().min(1).max(80),
});

// Strict single-type JSON Schema compatible with Gemini / OpenAI / Anthropic / Hermes MCP clients
const SUBTASKS_SCHEMA = {
  type: "array",
  description:
    "Array of subtasks. Each item requires 'title'; 'id' (auto-generated if omitted), 'done' (defaults to false), 'dueDate' (YYYY-MM-DD; pass '' to clear), and 'dueTime' (HH:mm; pass '' to clear) are optional. On update_todo, pass the full desired subtasks array (preserving existing items you want to keep).",
  items: {
    type: "object",
    properties: {
      id: {
        type: "string",
        description: "Existing subtask ID; omit when adding a new subtask",
      },
      title: {
        type: "string",
        description: "Subtask title",
      },
      done: {
        type: "boolean",
        description: "Whether the subtask is completed (defaults to false)",
      },
      dueDate: {
        type: "string",
        description:
          "Optional independent subtask date (YYYY-MM-DD); pass '' (empty string) to clear",
      },
      dueTime: {
        type: "string",
        description:
          "Optional independent subtask time (HH:mm); pass '' (empty string) to clear",
      },
    },
    required: ["title"],
  },
};

export const MCP_TOOLS = [
  {
    name: "get_console_context",
    description:
      "Get the user's current working console snapshot: today's focus todos, overdue tasks, current month/year goals, in-progress tasks, inbox ideas, active projects, and recent activity.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "get_schedule",
    description:
      "Get the user's schedule and goals for a specific Day (YYYY-MM-DD), Month (YYYY-MM), or Year (YYYY).",
    inputSchema: {
      type: "object",
      properties: {
        mode: {
          type: "string",
          enum: ["day", "month", "year"],
          description: "Time granularity (day, month, or year)",
        },
        key: {
          type: "string",
          description:
            "Optional period key: YYYY-MM-DD for day, YYYY-MM for month, YYYY for year. Defaults to current period.",
        },
      },
    },
  },
  {
    name: "add_idea",
    description:
      "Capture a quick idea, thought, or research note into the Idea Inbox.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", description: "Concise idea title" },
        content: {
          type: "string",
          description: "Detailed markdown notes or context",
        },
        tags: {
          type: "array",
          items: { type: "string" },
          description: "Optional tags like ['ai', 'product']",
        },
        pinned: { type: "boolean", description: "Pin to top of inbox" },
        source: {
          type: "string",
          description: "Agent source label, e.g. 'gemini', 'claude', 'agent'",
        },
      },
      required: ["title"],
    },
  },
  {
    name: "list_ideas",
    description: "List or search ideas from the Idea Inbox.",
    inputSchema: {
      type: "object",
      properties: {
        status: {
          type: "string",
          enum: ["inbox", "promoted", "archived"],
        },
        tag: { type: "string" },
        query: { type: "string" },
      },
    },
  },
  {
    name: "update_idea",
    description:
      "Update an existing idea's title, markdown content, tags, status, or pinned flag.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Idea ID" },
        title: { type: "string" },
        content: { type: "string" },
        tags: { type: "array", items: { type: "string" } },
        status: {
          type: "string",
          enum: ["inbox", "promoted", "archived"],
        },
        pinned: { type: "boolean" },
      },
      required: ["id"],
    },
  },
  {
    name: "delete_idea",
    description: "Delete an idea by ID.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Idea ID" },
      },
      required: ["id"],
    },
  },
  {
    name: "promote_idea_to_todo",
    description: "Promote an existing Idea into an actionable Todo task.",
    inputSchema: {
      type: "object",
      properties: {
        ideaId: { type: "string" },
        priority: {
          type: "string",
          enum: ["urgent", "high", "medium", "low"],
        },
        status: {
          type: "string",
          enum: ["backlog", "todo", "in_progress", "blocked", "done"],
        },
        isToday: { type: "boolean" },
        projectId: {
          type: "string",
          description: "Optional project ID; pass '' to leave unassigned",
        },
        dueDate: { type: "string", description: "Optional YYYY-MM-DD" },
        dueTime: { type: "string", description: "Optional HH:mm" },
      },
      required: ["ideaId"],
    },
  },
  {
    name: "add_todo",
    description:
      "Create a new Todo / task in the Personal Working Console, optionally including subtasks and progress.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        description: { type: "string" },
        status: {
          type: "string",
          enum: ["backlog", "todo", "in_progress", "blocked", "done"],
        },
        priority: {
          type: "string",
          enum: ["urgent", "high", "medium", "low"],
        },
        progress: {
          type: "integer",
          minimum: 0,
          maximum: 100,
          description:
            "Optional initial progress percentage (0-100); auto-computed from subtasks when omitted",
        },
        isToday: {
          type: "boolean",
          description: "Mark as part of Today's Focus",
        },
        projectId: {
          type: "string",
          description: "Optional project ID",
        },
        dueDate: { type: "string", description: "YYYY-MM-DD" },
        dueTime: { type: "string", description: "Optional HH:mm" },
        periodType: {
          type: "string",
          enum: ["day", "month", "year"],
          description: "Granularity: day task, month goal, or year goal",
        },
        periodKey: {
          type: "string",
          description: "YYYY-MM-DD, YYYY-MM, or YYYY",
        },
        estimatedDurationValue: {
          type: "integer",
          minimum: 0,
          maximum: 999,
          description:
            "Optional estimated duration numeric value for the main task (not supported for year goals); pass 0 to clear",
        },
        estimatedDurationUnit: {
          type: "string",
          enum: ["minute", "hour", "day", "week", "month", ""],
          description:
            "Optional estimated duration unit (minute, hour, day, week, month); pass '' (empty string) to clear",
        },
        tags: { type: "array", items: { type: "string" } },
        subtasks: SUBTASKS_SCHEMA,
        source: { type: "string" },
      },
      required: ["title"],
    },
  },
  {
    name: "list_todos",
    description:
      "List or filter todos and tasks with their subtasks, progress, worklogs, and dates.",
    inputSchema: {
      type: "object",
      properties: {
        status: {
          type: "string",
          enum: ["backlog", "todo", "in_progress", "blocked", "done"],
        },
        priority: {
          type: "string",
          enum: ["urgent", "high", "medium", "low"],
        },
        isToday: { type: "boolean" },
        periodType: { type: "string", enum: ["day", "month", "year"] },
        periodKey: { type: "string" },
        dueDate: { type: "string" },
        projectId: { type: "string" },
        query: { type: "string" },
      },
    },
  },
  {
    name: "get_todo",
    description:
      "Fetch a single Todo by ID, including all subtasks and progress worklogs.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Todo ID" },
      },
      required: ["id"],
    },
  },
  {
    name: "update_todo",
    description:
      "Update a todo's title, description, status, progress percentage (0-100), priority, project, tags, subtasks, date/time/period, or today flag, optionally appending a worklog note. Adding incomplete subtasks to a completed task automatically reverts status to in_progress.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        title: { type: "string" },
        description: { type: "string" },
        status: {
          type: "string",
          enum: ["backlog", "todo", "in_progress", "blocked", "done"],
        },
        priority: {
          type: "string",
          enum: ["urgent", "high", "medium", "low"],
        },
        progress: { type: "integer", minimum: 0, maximum: 100 },
        projectId: {
          type: "string",
          description: "Project ID; pass '' (empty string) to clear",
        },
        dueDate: {
          type: "string",
          description: "YYYY-MM-DD; pass '' (empty string) to clear",
        },
        dueTime: {
          type: "string",
          description: "HH:mm; pass '' (empty string) to clear",
        },
        periodType: { type: "string", enum: ["day", "month", "year"] },
        periodKey: {
          type: "string",
          description: "YYYY-MM-DD, YYYY-MM, or YYYY; pass '' to clear",
        },
        estimatedDurationValue: {
          type: "integer",
          minimum: 0,
          maximum: 999,
          description:
            "Optional estimated duration numeric value for the main task (ignored/cleared for year goals); pass 0 to clear",
        },
        estimatedDurationUnit: {
          type: "string",
          enum: ["minute", "hour", "day", "week", "month", ""],
          description:
            "Optional estimated duration unit (minute, hour, day, week, month); pass '' (empty string) to clear",
        },
        isToday: { type: "boolean" },
        tags: { type: "array", items: { type: "string" } },
        subtasks: SUBTASKS_SCHEMA,
        logNote: { type: "string" },
        source: { type: "string" },
      },
      required: ["id"],
    },
  },
  {
    name: "reorder_todos",
    description:
      "Batch reorder todos and optionally change their Kanban status in one call.",
    inputSchema: {
      type: "object",
      properties: {
        items: {
          type: "array",
          description: "Ordered list of todo items with sortOrder",
          items: {
            type: "object",
            properties: {
              id: { type: "string", description: "Todo ID" },
              sortOrder: {
                type: "integer",
                description: "Ascending display sort order (e.g. 1000, 2000)",
              },
              status: {
                type: "string",
                enum: ["backlog", "todo", "in_progress", "blocked", "done"],
              },
            },
            required: ["id", "sortOrder"],
          },
        },
      },
      required: ["items"],
    },
  },
  {
    name: "delete_todo",
    description: "Delete a todo by ID.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Todo ID" },
      },
      required: ["id"],
    },
  },
  {
    name: "log_task_progress",
    description:
      "Append a progress worklog entry to a todo and optionally update its progress percentage and status.",
    inputSchema: {
      type: "object",
      properties: {
        todoId: { type: "string" },
        content: { type: "string", description: "What progress was made" },
        progress: { type: "integer", minimum: 0, maximum: 100 },
        status: {
          type: "string",
          enum: ["backlog", "todo", "in_progress", "blocked", "done"],
        },
        clientRequestId: {
          type: "string",
          description: "Optional idempotency key to prevent duplicate logs",
        },
      },
      required: ["todoId", "content"],
    },
  },
  {
    name: "delete_task_log",
    description: "Delete a specific worklog entry from a todo.",
    inputSchema: {
      type: "object",
      properties: {
        todoId: { type: "string", description: "Todo ID" },
        logId: { type: "string", description: "Task log entry ID" },
      },
      required: ["todoId", "logId"],
    },
  },
  {
    name: "list_projects",
    description: "List all projects and their completion stats.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "create_project",
    description: "Create a new project to group related todos.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        description: { type: "string" },
        color: { type: "string" },
        icon: { type: "string" },
      },
      required: ["name"],
    },
  },
  {
    name: "update_project",
    description:
      "Update an existing project's name, description, color, icon, or status (active/archived).",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Project ID" },
        name: { type: "string" },
        description: { type: "string" },
        color: { type: "string" },
        icon: { type: "string" },
        status: { type: "string", enum: ["active", "archived"] },
      },
      required: ["id"],
    },
  },
  {
    name: "delete_project",
    description:
      "Delete a project by ID (associated todos remain intact with projectId cleared).",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Project ID" },
      },
      required: ["id"],
    },
  },
];

export interface McpHandleOutcome {
  isNotification?: boolean;
  body?: Record<string, unknown>;
  auditTarget?: string;
  auditStatus: number;
}

export function isPlainRpcRequest(raw: unknown): raw is JsonRpcRequest {
  return (
    Boolean(raw) &&
    typeof raw === "object" &&
    !Array.isArray(raw) &&
    typeof (raw as JsonRpcRequest).method === "string"
  );
}

export function handleMcpRpc(
  req: JsonRpcRequest,
  actor = "mcp",
  scope: TokenScope = "read"
): McpHandleOutcome {
  const id = req.id ?? null;

  if (req.method.startsWith("notifications/") || req.id === undefined) {
    return { isNotification: true, auditStatus: 202 };
  }

  if (req.method === "initialize") {
    const requestedVersion =
      typeof req.params?.protocolVersion === "string"
        ? req.params.protocolVersion
        : "2025-03-26";

    return {
      auditTarget: "mcp:initialize",
      auditStatus: 200,
      body: {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: requestedVersion,
          capabilities: {
            tools: { listChanged: false },
          },
          serverInfo: {
            name: "personal-working-console",
            version: "1.0.0",
          },
        },
      },
    };
  }

  if (req.method === "ping") {
    return {
      auditStatus: 200,
      body: { jsonrpc: "2.0", id, result: {} },
    };
  }

  if (req.method === "tools/list") {
    const visibleTools =
      scope !== "write"
        ? MCP_TOOLS.filter((t) => READ_ONLY_TOOLS.has(t.name))
        : MCP_TOOLS;
    return {
      auditTarget: "mcp:tools/list",
      auditStatus: 200,
      body: {
        jsonrpc: "2.0",
        id,
        result: { tools: visibleTools },
      },
    };
  }

  if (req.method === "tools/call") {
    const params =
      req.params && typeof req.params === "object" ? req.params : {};
    const toolName = typeof params.name === "string" ? params.name : "";
    const args =
      params.arguments &&
      typeof params.arguments === "object" &&
      !Array.isArray(params.arguments)
        ? (params.arguments as Record<string, unknown>)
        : {};

    if (scope !== "write" && !READ_ONLY_TOOLS.has(toolName)) {
      return {
        auditTarget: `tool:${toolName || "unknown"}`,
        auditStatus: 403,
        body: {
          jsonrpc: "2.0",
          id,
          result: {
            isError: true,
            content: [
              {
                type: "text",
                text: `Forbidden: API token has read-only scope and cannot call '${toolName}'.`,
              },
            ],
          },
        },
      };
    }

    try {
      const output = executeMcpTool(toolName, args, actor);
      return {
        auditTarget: `tool:${toolName}`,
        auditStatus: 200,
        body: {
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify(output, null, 2),
              },
            ],
          },
        },
      };
    } catch (error) {
      return {
        auditTarget: `tool:${toolName || "unknown"}`,
        auditStatus: 400,
        body: {
          jsonrpc: "2.0",
          id,
          result: {
            isError: true,
            content: [
              {
                type: "text",
                text: error instanceof Error ? error.message : String(error),
              },
            ],
          },
        },
      };
    }
  }

  return {
    auditTarget: `mcp:${req.method}`,
    auditStatus: 404,
    body: {
      jsonrpc: "2.0",
      id,
      error: {
        code: -32601,
        message: `Method not found: ${req.method}`,
      },
    },
  };
}

function parseOrThrow<S extends z.ZodTypeAny>(
  schema: S,
  input: unknown
): z.output<S> {
  const res = schema.safeParse(input);
  if (!res.success) {
    throw new Error(
      `Invalid tool arguments: ${res.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`
    );
  }
  return res.data;
}

function executeMcpTool(
  name: string,
  args: Record<string, unknown>,
  actor: string
): unknown {
  switch (name) {
    case "get_console_context":
      return getAgentContextSummary();

    case "get_schedule": {
      const data = parseOrThrow(getScheduleArgsSchema, args);
      return getSchedule(data.mode || "day", data.key);
    }

    case "add_idea": {
      const data = parseOrThrow(createIdeaSchema, args);
      return createIdea({ ...data, source: data.source || actor }, actor);
    }

    case "list_ideas": {
      const data = parseOrThrow(listIdeasArgsSchema, args);
      return listIdeas(data);
    }

    case "update_idea": {
      const data = parseOrThrow(updateIdeaArgsSchema, args);
      const { id, ...patch } = data;
      const updated = updateIdea(id, patch);
      if (!updated) throw new Error(`Idea not found: ${id}`);
      return updated;
    }

    case "delete_idea": {
      const data = parseOrThrow(idArgSchema, args);
      const ok = deleteIdea(data.id);
      if (!ok) throw new Error(`Idea not found: ${data.id}`);
      return { deleted: true, id: data.id };
    }

    case "promote_idea_to_todo": {
      const data = parseOrThrow(promoteArgsSchema, args);
      const { ideaId, ...options } = data;
      const res = promoteIdeaToTodo(ideaId, options, actor);
      if (!res) throw new Error(`Idea not found: ${ideaId}`);
      return res;
    }

    case "add_todo": {
      const data = parseOrThrow(createTodoSchema, args);
      return createTodo({ ...data, source: data.source || actor }, actor);
    }

    case "list_todos": {
      const data = parseOrThrow(listTodosArgsSchema, args);
      return listTodos({ ...data, includeLogs: true });
    }

    case "get_todo": {
      const data = parseOrThrow(idArgSchema, args);
      const todo = getTodoById(data.id);
      if (!todo) throw new Error(`Todo not found: ${data.id}`);
      return todo;
    }

    case "update_todo": {
      const data = parseOrThrow(updateTodoArgsSchema, args);
      const { id, ...patch } = data;
      const updated = updateTodo(id, patch, actor);
      if (!updated) throw new Error(`Todo not found: ${id}`);
      return updated;
    }

    case "reorder_todos": {
      const data = parseOrThrow(reorderTodosSchema, args);
      const updated = reorderTodos(data.items, actor);
      return { count: updated.length, todos: updated };
    }

    case "delete_todo": {
      const data = parseOrThrow(idArgSchema, args);
      const ok = deleteTodo(data.id);
      if (!ok) throw new Error(`Todo not found: ${data.id}`);
      return { deleted: true, id: data.id };
    }

    case "log_task_progress": {
      const data = parseOrThrow(logProgressArgsSchema, args);
      const { todoId, ...logInput } = data;
      const res = addTaskLog(
        todoId,
        { ...logInput, author: actor },
        actor
      );
      if (!res) throw new Error(`Todo not found: ${todoId}`);
      return res;
    }

    case "delete_task_log": {
      const data = parseOrThrow(deleteTaskLogArgsSchema, args);
      const updated = deleteTaskLog(data.todoId, data.logId);
      if (!updated) {
        throw new Error(
          `Todo or task log not found: ${data.todoId} / ${data.logId}`
        );
      }
      return updated;
    }

    case "list_projects":
      return listProjects();

    case "create_project": {
      const data = parseOrThrow(createProjectSchema, args);
      return createProject(data, actor);
    }

    case "update_project": {
      const data = parseOrThrow(updateProjectArgsSchema, args);
      const { id, ...patch } = data;
      const updated = updateProject(id, patch);
      if (!updated) throw new Error(`Project not found: ${id}`);
      return updated;
    }

    case "delete_project": {
      const data = parseOrThrow(idArgSchema, args);
      const ok = deleteProject(data.id);
      if (!ok) throw new Error(`Project not found: ${data.id}`);
      return { deleted: true, id: data.id };
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}
