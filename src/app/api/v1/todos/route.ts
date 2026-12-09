import { requireApiAuth } from "@/lib/api-guard";
import { createTodo, listTodos } from "@/lib/console-service";
import { apiError, apiOk, createTodoSchema } from "@/lib/validation";
import type { TodoPeriodType, TodoPriority, TodoStatus } from "@/types/console";

export async function GET(request: Request) {
  const guard = await requireApiAuth(request);
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") as TodoStatus | null;
  const priority = searchParams.get("priority") as TodoPriority | null;
  const projectId = searchParams.get("projectId") || undefined;
  const periodType = searchParams.get("periodType") as TodoPeriodType | null;
  const periodKey = searchParams.get("periodKey") || undefined;
  const dueDate = searchParams.get("dueDate") || undefined;
  const isTodayParam = searchParams.get("isToday");
  const query = searchParams.get("q") || undefined;
  const includeLogs = searchParams.get("includeLogs") !== "false";

  const items = listTodos({
    status: status || undefined,
    priority: priority || undefined,
    projectId,
    periodType: periodType || undefined,
    periodKey,
    dueDate,
    isToday:
      isTodayParam === "true"
        ? true
        : isTodayParam === "false"
          ? false
          : undefined,
    query,
    includeLogs,
  });

  return apiOk(items);
}

export async function POST(request: Request) {
  const guard = await requireApiAuth(request);
  if (!guard.ok) return guard.response;

  const body = await request.json().catch(() => null);
  const parsed = createTodoSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("Invalid todo payload", 400, parsed.error.flatten());
  }

  const created = createTodo(parsed.data, guard.auth.actor);
  return apiOk(created, 201);
}
