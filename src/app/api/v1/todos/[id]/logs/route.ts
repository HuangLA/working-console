import { requireApiAuth } from "@/lib/api-guard";
import { addTaskLog } from "@/lib/console-service";
import { addTaskLogSchema, apiError, apiOk } from "@/lib/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiAuth(request);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = addTaskLogSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("Invalid progress log payload", 400, parsed.error.flatten());
  }

  const result = addTaskLog(id, parsed.data, guard.auth.actor);
  if (!result) return apiError("Todo not found", 404);
  return apiOk(result, result.deduplicated ? 200 : 201);
}
