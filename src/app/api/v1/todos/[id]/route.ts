import { requireApiAuth } from "@/lib/api-guard";
import { deleteTodo, getTodoById, updateTodo } from "@/lib/console-service";
import { apiError, apiOk, updateTodoSchema } from "@/lib/validation";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiAuth(request);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const todo = getTodoById(id);
  if (!todo) return apiError("Todo not found", 404);
  return apiOk(todo);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiAuth(request);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateTodoSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("Invalid todo update payload", 400, parsed.error.flatten());
  }

  const updated = updateTodo(id, parsed.data, guard.auth.actor);
  if (!updated) return apiError("Todo not found", 404);
  return apiOk(updated);
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiAuth(request);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const deleted = deleteTodo(id);
  if (!deleted) return apiError("Todo not found", 404);
  return apiOk({ deleted: true, id });
}
