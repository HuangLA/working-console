export type Locale = "zh" | "en";
export type TokenScope = "read" | "write";
export type TodoStatus = "backlog" | "todo" | "in_progress" | "blocked" | "done";
export type TodoPriority = "urgent" | "high" | "medium" | "low";
export type TodoPeriodType = "day" | "month" | "year";
export type EstimatedDurationUnit = "minute" | "hour" | "day" | "week" | "month";
export type IdeaStatus = "inbox" | "promoted" | "archived";
export type NavTab =
  | "today"
  | "schedule"
  | "inbox"
  | "tasks"
  | "projects"
  | "activity"
  | "agents";

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
  dueDate?: string | null;
  dueTime?: string | null;
}

export interface ProjectDTO {
  id: string;
  name: string;
  description: string;
  color: string;
  icon: string;
  status: "active" | "archived";
  createdAt: number;
  updatedAt: number;
  stats?: {
    total: number;
    done: number;
    inProgress: number;
  };
}

export interface IdeaDTO {
  id: string;
  title: string;
  content: string;
  tags: string[];
  status: IdeaStatus;
  promotedTodoId: string | null;
  source: string;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface TaskLogDTO {
  id: string;
  todoId: string;
  content: string;
  progressSnapshot: number | null;
  author: string;
  createdAt: number;
}

export interface TodoDTO {
  id: string;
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
  source: string;
  sortOrder: number;
  createdAt: number;
  updatedAt: number;
  completedAt: number | null;
  logs?: TaskLogDTO[];
}

export interface ActivityDTO {
  id: string;
  actor: string;
  action: string;
  entityType: "idea" | "todo" | "project";
  entityId: string;
  entityTitle: string;
  summary: string;
  createdAt: number;
}

export interface ApiTokenDTO {
  id: string;
  name: string;
  agentName: string;
  scope: TokenScope;
  tokenPrefix: string;
  allowedIps: string;
  expiresAt: number | null;
  lastUsedAt: number | null;
  createdAt: number;
}

export type OAuthConnectionStatus =
  | "active"
  | "access_expired"
  | "refresh_expired"
  | "revoked";

export interface OAuthConnectionDTO {
  id: string;
  clientId: string;
  clientName: string;
  authMethod: string;
  scope: string;
  resource: string | null;
  status: OAuthConnectionStatus;
  accessExpiresAt: number;
  refreshExpiresAt: number | null;
  revokedAt: number | null;
  lastUsedAt: number | null;
  createdAt: number;
}

export interface AgentAuditLogDTO {
  id: string;
  tokenId: string | null;
  actor: string;
  method: string;
  target: string;
  clientIp: string;
  statusCode: number;
  createdAt: number;
}

export interface ScheduleDayPayload {
  mode: "day";
  key: string;
  today: string;
  dayTodos: TodoDTO[];
  overdueTodos: TodoDTO[];
  monthGoals: TodoDTO[];
  yearGoals: TodoDTO[];
}

export interface ScheduleMonthPayload {
  mode: "month";
  key: string;
  today: string;
  monthGoals: TodoDTO[];
  yearGoals: TodoDTO[];
  todosByDate: Record<string, TodoDTO[]>;
}

export interface ScheduleYearPayload {
  mode: "year";
  key: string;
  today: string;
  yearGoals: TodoDTO[];
  monthGoalsByMonth: Record<string, TodoDTO[]>;
  dailyCounts: Record<string, { total: number; done: number }>;
}

export type SchedulePayload =
  | ScheduleDayPayload
  | ScheduleMonthPayload
  | ScheduleYearPayload;

export interface ConsoleBootstrapPayload {
  projects: ProjectDTO[];
  ideas: IdeaDTO[];
  todos: TodoDTO[];
  activity: ActivityDTO[];
  authEnabled: boolean;
  passwordManagedByEnv: boolean;
}
