import { requireApiAuth } from "@/lib/api-guard";
import { promoteIdeaToTodo } from "@/lib/console-service";
import { apiError, apiOk, promoteIdeaSchema } from "@/lib/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiAuth(request);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  const parsed = promoteIdeaSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("Invalid promote options", 400, parsed.error.flatten());
  }

  const result = promoteIdeaToTodo(id, parsed.data, guard.auth.actor);
  if (!result) return apiError("Idea not found", 404);
  return apiOk(result, 201);
}
