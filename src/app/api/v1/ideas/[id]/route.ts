import { requireApiAuth } from "@/lib/api-guard";
import { deleteIdea, updateIdea } from "@/lib/console-service";
import { apiError, apiOk, updateIdeaSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiAuth(request);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateIdeaSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("Invalid idea update payload", 400, parsed.error.flatten());
  }

  const updated = updateIdea(id, parsed.data);
  if (!updated) return apiError("Idea not found", 404);
  return apiOk(updated);
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiAuth(request);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const deleted = deleteIdea(id);
  if (!deleted) return apiError("Idea not found", 404);
  return apiOk({ deleted: true, id });
}
