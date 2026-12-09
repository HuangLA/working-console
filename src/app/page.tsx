import { redirect } from "next/navigation";
import { getAuthConfig, isBrowserAuthenticated } from "@/lib/auth";
import {
  listActivity,
  listIdeas,
  listProjects,
  listTodos,
} from "@/lib/console-service";
import { ConsoleShell } from "@/components/console-shell";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const authed = await isBrowserAuthenticated();
  if (!authed) {
    redirect("/login");
  }

  const { authEnabled, passwordManagedByEnv } = getAuthConfig();

  const initialData = {
    projects: listProjects(),
    ideas: listIdeas(),
    todos: listTodos({ includeLogs: true }),
    activity: listActivity(60),
    authEnabled,
    passwordManagedByEnv,
  };

  return <ConsoleShell initialData={initialData} />;
}
