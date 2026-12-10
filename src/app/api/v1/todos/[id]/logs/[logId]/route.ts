import { requireApiAuth } from "@/lib/api-guard";
import { deleteTaskLog } from "@/lib/console-service";
import { apiError, apiOk } from "@/lib/validation";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; logId: string }> }
) {
  const guard = await requireApiAuth(request, "write");
  if (!guard.ok) return guard.response;

  const { id, logId } = await context.params;
  const updatedTodo = deleteTaskLog(id, logId);
  if (!updatedTodo) return apiError("Worklog not found", 404);
  return apiOk(updatedTodo);
}
