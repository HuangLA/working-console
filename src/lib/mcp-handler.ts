import { z } from "zod";
import {
  addTaskLog,
  createIdea,
  createProject,
  createTodo,
  getAgentContextSummary,
  getSchedule,
  listIdeas,
  listProjects,
  listTodos,
  promoteIdeaToTodo,
  updateTodo,
} from "./console-service";
import {
  addTaskLogSchema,
  createIdeaSchema,
  createProjectSchema,
  createTodoSchema,
  ideaStatusSchema,
  promoteIdeaSchema,
  todoPeriodTypeSchema,
  todoPrioritySchema,
  todoStatusSchema,
  updateTodoSchema,
} from "./validation";
import type { TokenScope } from "@/types/console";

export interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

const READ_ONLY_TOOLS = new Set([
  "get_console_context",
  "get_schedule",
  "list_ideas",
  "list_todos",
  "list_projects",
]);

const listIdeasArgsSchema = z.object({
  status: ideaStatusSchema.optional(),
  tag: z.string().trim().max(60).optional(),
  query: z.string().trim().max(200).optional(),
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
          description: "Agent source label, e.g. 'claude', 'cursor', 'agent'",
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
        isToday: { type: "boolean" },
        projectId: { type: "string" },
      },
      required: ["ideaId"],
    },
  },
  {
    name: "add_todo",
    description: "Create a new Todo / task in the Personal Working Console.",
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
        isToday: {
          type: "boolean",
          description: "Mark as part of Today's Focus",
        },
        projectId: { type: "string" },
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
        tags: { type: "array", items: { type: "string" } },
        source: { type: "string" },
      },
      required: ["title"],
    },
  },
  {
    name: "list_todos",
    description: "List or filter todos and tasks with their progress and dates.",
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
    name: "update_todo",
    description:
      "Update a todo's status, progress percentage (0-100), priority, date/time/period, or today flag, optionally appending a worklog note.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        title: { type: "string" },
        status: {
          type: "string",
          enum: ["backlog", "todo", "in_progress", "blocked", "done"],
        },
        priority: {
          type: "string",
          enum: ["urgent", "high", "medium", "low"],
        },
        progress: { type: "number", minimum: 0, maximum: 100 },
        dueDate: { type: "string" },
        dueTime: { type: "string" },
        periodType: { type: "string", enum: ["day", "month", "year"] },
        periodKey: { type: "string" },
        isToday: { type: "boolean" },
        logNote: { type: "string" },
        source: { type: "string" },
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
        progress: { type: "number", minimum: 0, maximum: 100 },
        status: {
          type: "string",
          enum: ["backlog", "todo", "in_progress", "blocked", "done"],
        },
      },
      required: ["todoId", "content"],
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
      },
      required: ["name"],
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

function parseOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  const res = schema.safeParse(input);
  if (!res.success) {
    throw new Error(`Invalid tool arguments: ${res.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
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

    case "update_todo": {
      const data = parseOrThrow(updateTodoArgsSchema, args);
      const { id, ...patch } = data;
      const updated = updateTodo(id, patch, actor);
      if (!updated) throw new Error(`Todo not found: ${id}`);
      return updated;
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

    case "list_projects":
      return listProjects();

    case "create_project": {
      const data = parseOrThrow(createProjectSchema, args);
      return createProject(data, actor);
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}
