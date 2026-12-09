import { requireApiAuth } from "@/lib/api-guard";
import { deleteProject, updateProject } from "@/lib/console-service";
import { apiError, apiOk, updateProjectSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiAuth(request);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateProjectSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("Invalid project payload", 400, parsed.error.flatten());
  }

  const updated = updateProject(id, parsed.data);
  if (!updated) return apiError("Project not found", 404);
  return apiOk(updated);
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiAuth(request);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const deleted = deleteProject(id);
  if (!deleted) return apiError("Project not found", 404);
  return apiOk({ deleted: true, id });
}
