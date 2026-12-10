export const MCP_TOOL_NAMES = [
  "get_console_context",
  "get_schedule",
  "add_idea",
  "list_ideas",
  "update_idea",
  "delete_idea",
  "promote_idea_to_todo",
  "add_todo",
  "list_todos",
  "get_todo",
  "update_todo",
  "reorder_todos",
  "delete_todo",
  "log_task_progress",
  "delete_task_log",
  "list_projects",
  "create_project",
  "update_project",
  "delete_project",
] as const;

export type McpToolName = (typeof MCP_TOOL_NAMES)[number];

export const MCP_READ_ONLY_TOOL_NAMES: readonly McpToolName[] = [
  "get_console_context",
  "get_schedule",
  "list_ideas",
  "list_todos",
  "get_todo",
  "list_projects",
] as const;

export const MCP_TOOL_COUNT = MCP_TOOL_NAMES.length;
