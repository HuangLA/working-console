import { requireApiAuth } from "@/lib/api-guard";
import { createIdea, listIdeas } from "@/lib/console-service";
import { apiError, apiOk, createIdeaSchema } from "@/lib/validation";
import type { IdeaStatus } from "@/types/console";

export async function GET(request: Request) {
  const guard = await requireApiAuth(request);
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") as IdeaStatus | null;
  const tag = searchParams.get("tag") || undefined;
  const query = searchParams.get("q") || undefined;

  const items = listIdeas({
    status: status || undefined,
    tag,
    query,
  });
  return apiOk(items);
}

export async function POST(request: Request) {
  const guard = await requireApiAuth(request);
  if (!guard.ok) return guard.response;

  const body = await request.json().catch(() => null);
  const parsed = createIdeaSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("Invalid idea payload", 400, parsed.error.flatten());
  }

  const created = createIdea(parsed.data, guard.auth.actor);
  return apiOk(created, 201);
}
