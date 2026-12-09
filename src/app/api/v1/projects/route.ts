import { requireApiAuth } from "@/lib/api-guard";
import { createProject, listProjects } from "@/lib/console-service";
import { apiError, apiOk, createProjectSchema } from "@/lib/validation";

export async function GET(request: Request) {
  const guard = await requireApiAuth(request);
  if (!guard.ok) return guard.response;

  return apiOk(listProjects());
}

export async function POST(request: Request) {
  const guard = await requireApiAuth(request);
  if (!guard.ok) return guard.response;

  const body = await request.json().catch(() => null);
  const parsed = createProjectSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("Invalid project payload", 400, parsed.error.flatten());
  }

  const created = createProject(parsed.data, guard.auth.actor);
  return apiOk(created, 201);
}
