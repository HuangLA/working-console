import { requireApiAuth } from "@/lib/api-guard";
import { reorderTodos } from "@/lib/console-service";
import { apiError, apiOk, reorderTodosSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const guard = await requireApiAuth(request, "write");
  if (!guard.ok) return guard.response;

  const body = await request.json().catch(() => null);
  const parsed = reorderTodosSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "Invalid reorder payload",
      400,
      parsed.error.flatten()
    );
  }

  const updated = reorderTodos(parsed.data.items, guard.auth.actor);
  return apiOk(updated);
}
