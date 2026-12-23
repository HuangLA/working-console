"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  Bot,
  CalendarDays,
  CheckSquare,
  FolderKanban,
  Languages,
  Lightbulb,
  LogOut,
  Moon,
  Plus,
  Search,
  Sparkles,
  Sun,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import { I18N } from "@/lib/i18n";
import type {
  ActivityDTO,
  ConsoleBootstrapPayload,
  EstimatedDurationUnit,
  IdeaDTO,
  Locale,
  NavTab,
  ProjectDTO,
  Subtask,
  TodoDTO,
  TodoPeriodType,
  TodoPriority,
  TodoStatus,
} from "@/types/console";
import { CommandPalette } from "./command-palette";
import { DetailDrawer } from "./detail-drawer";
import { QuickCaptureModal } from "./quick-capture-modal";
import {
  PullToRefreshIndicator,
  usePullToRefresh,
} from "./ui/pull-to-refresh";
import { useToast } from "./ui/toast";
import { ActivityView } from "./views/activity-view";
import { AgentBridgeView } from "./views/agent-bridge-view";
import { InboxView } from "./views/inbox-view";
import { ProjectsView } from "./views/projects-view";
import { ScheduleView } from "./views/schedule-view";
import { TasksView } from "./views/tasks-view";
import { TodayView } from "./views/today-view";

export function ConsoleShell({
  initialData,
}: {
  initialData: ConsoleBootstrapPayload;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  const [locale, setLocale] = useState<Locale>("zh");
  const [activeTab, setActiveTab] = useState<NavTab>("today");
  const [taskProjectFilter, setTaskProjectFilter] = useState<string>("all");

  const [projects, setProjects] = useState<ProjectDTO[]>(initialData.projects);
  const [ideas, setIdeas] = useState<IdeaDTO[]>(initialData.ideas);
  const [todos, setTodos] = useState<TodoDTO[]>(initialData.todos);
  const [activity, setActivity] = useState<ActivityDTO[]>(initialData.activity);
  const [authEnabled, setAuthEnabled] = useState<boolean>(
    initialData.authEnabled
  );

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureMode, setCaptureMode] = useState<"idea" | "todo">("idea");

  const [selectedTodoId, setSelectedTodoId] = useState<string | null>(null);
  const [selectedIdeaId, setSelectedIdeaId] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const mainRef = useRef<HTMLElement | null>(null);
  const [scheduleJump, setScheduleJump] = useState<{
    mode: "day" | "month" | "year";
    date: string;
    seq: number;
  } | null>(null);

  const copy = I18N[locale];

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    mainRef.current?.scrollTo({ top: 0 });
  }, [activeTab]);

  useEffect(() => {
    setMounted(true);
    const savedLocale = localStorage.getItem("pwc_locale");
    if (savedLocale === "zh" || savedLocale === "en") {
      setLocale(savedLocale);
    }
  }, []);

  function toggleLocale() {
    const next: Locale = locale === "zh" ? "en" : "zh";
    setLocale(next);
    localStorage.setItem("pwc_locale", next);
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (
        !isTyping &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        e.key.toLowerCase() === "c" &&
        !paletteOpen &&
        !captureOpen
      ) {
        e.preventDefault();
        setCaptureMode(activeTab === "inbox" ? "idea" : "todo");
        requestAnimationFrame(() => setCaptureOpen(true));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [paletteOpen, captureOpen, activeTab]);

  const refreshAll = useCallback(async (): Promise<boolean> => {
    try {
      const [pRes, iRes, tRes, aRes] = await Promise.all([
        fetch("/api/v1/projects", { cache: "no-store" }),
        fetch("/api/v1/ideas", { cache: "no-store" }),
        fetch("/api/v1/todos", { cache: "no-store" }),
        fetch("/api/v1/activity", { cache: "no-store" }),
      ]);

      if (
        [pRes, iRes, tRes, aRes].some((res) => res.status === 401)
      ) {
        window.location.href = "/login";
        return false;
      }

      if ([pRes, iRes, tRes, aRes].some((res) => !res.ok)) {
        toast(copy.common.refreshFailed, "error");
        return false;
      }

      const [pJson, iJson, tJson, aJson] = await Promise.all([
        pRes.json(),
        iRes.json(),
        tRes.json(),
        aRes.json(),
      ]);

      if (!pJson.ok || !iJson.ok || !tJson.ok || !aJson.ok) {
        toast(copy.common.refreshFailed, "error");
        return false;
      }

      setProjects(pJson.data);
      setIdeas(iJson.data);
      setTodos(tJson.data);
      setActivity(aJson.data);
      setRefreshTick((n) => n + 1);
      return true;
    } catch {
      toast(copy.common.refreshFailed, "error");
      return false;
    }
  }, [copy.common.refreshFailed, toast]);

  const ptr = usePullToRefresh({
    containerRef: mainRef,
    disabled:
      paletteOpen ||
      captureOpen ||
      Boolean(selectedTodoId) ||
      Boolean(selectedIdeaId),
    onRefresh: refreshAll,
  });

  async function handleCreateIdea(input: {
    title: string;
    content: string;
    tags: string[];
    pinned: boolean;
  }) {
    const res = await fetch("/api/v1/ideas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (res.ok) {
      await refreshAll();
      toast(locale === "zh" ? "灵感已存入收件箱" : "Idea saved");
    }
  }

  async function handleQuickAddIdea(title: string) {
    await handleCreateIdea({ title, content: "", tags: [], pinned: false });
  }

  async function handleUpdateIdea(
    id: string,
    patch: Partial<{
      title: string;
      content: string;
      pinned: boolean;
      status: "inbox" | "promoted" | "archived";
    }>
  ) {
    const res = await fetch(`/api/v1/ideas/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      await refreshAll();
    }
  }

  async function handlePromoteIdea(id: string) {
    const res = await fetch(`/api/v1/ideas/${id}/promote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isToday: true, priority: "medium" }),
    });
    if (res.ok) {
      await refreshAll();
      toast(locale === "zh" ? "已转化为今日 Todo" : "Promoted to Todo");
    }
  }

  async function handleDeleteIdea(id: string) {
    const res = await fetch(`/api/v1/ideas/${id}`, { method: "DELETE" });
    if (res.ok) {
      await refreshAll();
      toast(locale === "zh" ? "灵感已删除" : "Idea deleted", "info");
    }
  }

  async function handleCreateTodo(input: {
    title: string;
    description: string;
    priority: TodoPriority;
    projectId: string | null;
    dueDate: string | null;
    dueTime: string | null;
    periodType: TodoPeriodType;
    periodKey: string | null;
    estimatedDurationValue?: number | null;
    estimatedDurationUnit?: EstimatedDurationUnit | null;
    isToday: boolean;
    tags: string[];
  }) {
    const res = await fetch("/api/v1/todos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (res.ok) {
      await refreshAll();
      toast(locale === "zh" ? "已创建" : "Created");
    }
  }

  async function handleUpdateTodo(
    id: string,
    patch: Partial<{
      title: string;
      description: string;
      status: TodoStatus;
      priority: TodoPriority;
      progress: number;
      projectId: string | null;
      dueDate: string | null;
      dueTime: string | null;
      periodType: TodoPeriodType;
      periodKey: string | null;
      estimatedDurationValue: number | null;
      estimatedDurationUnit: EstimatedDurationUnit | null;
      isToday: boolean;
      subtasks: Subtask[];
    }>
  ) {
    const res = await fetch(`/api/v1/todos/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      await refreshAll();
    }
  }

  async function handleToggleTodoDone(todo: TodoDTO) {
    const nextStatus: TodoStatus = todo.status === "done" ? "todo" : "done";
    await handleUpdateTodo(todo.id, { status: nextStatus });
    if (nextStatus === "done") {
      toast(locale === "zh" ? "已完成" : "Completed");
    }
  }

  async function handleToggleSubtask(todo: TodoDTO, subId: string) {
    const next = todo.subtasks.map((s) =>
      s.id === subId ? { ...s, done: !s.done } : s
    );
    const willReopen =
      todo.status === "done" && next.some((s) => !s.done);
    await handleUpdateTodo(todo.id, { subtasks: next });
    if (willReopen) {
      toast(
        locale === "zh"
          ? "子任务未完成，任务自动回退至「进行中」"
          : "Incomplete subtask — task moved back to In Progress",
        "info"
      );
    }
  }

  async function handleReorderTodos(
    items: Array<{ id: string; sortOrder: number; status?: TodoStatus }>,
    toastMessage?: string
  ) {
    if (items.length === 0) return;

    const patchMap = new Map(items.map((item) => [item.id, item]));
    const now = Date.now();
    setTodos((prev) =>
      prev
        .map((todo) => {
          const patch = patchMap.get(todo.id);
          if (!patch) return todo;
          const nextStatus = patch.status ?? todo.status;
          let nextProgress = todo.progress;
          if (patch.status && patch.status !== todo.status) {
            if (patch.status === "done") {
              nextProgress = 100;
            } else if (todo.status === "done" && todo.progress === 100) {
              nextProgress = 50;
            }
          }
          return {
            ...todo,
            sortOrder: patch.sortOrder,
            status: nextStatus,
            progress: nextProgress,
            completedAt:
              nextStatus === "done" ? todo.completedAt ?? now : null,
            updatedAt:
              patch.status && patch.status !== todo.status
                ? now
                : todo.updatedAt,
          };
        })
        .sort(
          (a, b) => a.sortOrder - b.sortOrder || b.createdAt - a.createdAt
        )
    );

    try {
      const res = await fetch("/api/v1/todos/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        data?: TodoDTO[];
      } | null;
      if (res.ok && json?.ok && Array.isArray(json.data)) {
        setTodos(json.data);
        if (toastMessage) {
          toast(toastMessage, "info");
        }
        void refreshAll();
      } else {
        await refreshAll();
        toast(locale === "zh" ? "排序保存失败" : "Failed to save order", "error");
      }
    } catch {
      await refreshAll();
      toast(locale === "zh" ? "排序保存失败" : "Failed to save order", "error");
    }
  }

  async function handleAddTodoLog(
    todoId: string,
    content: string,
    progress?: number,
    clientRequestId?: string
  ): Promise<boolean> {
    try {
      const res = await fetch(`/api/v1/todos/${todoId}/logs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, progress, clientRequestId }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        data?: { deduplicated?: boolean };
      } | null;
      if (res.ok && json?.ok) {
        await refreshAll();
        toast(
          json.data?.deduplicated
            ? locale === "zh"
              ? "该条进度已记录，已忽略重复提交"
              : "Already logged — duplicate ignored"
            : locale === "zh"
              ? "已追加工作进度"
              : "Worklog added",
          json.data?.deduplicated ? "info" : "success"
        );
        return true;
      }
      toast(
        locale === "zh" ? "记录失败，请稍后重试" : "Failed to save worklog",
        "error"
      );
      return false;
    } catch {
      toast(
        locale === "zh" ? "网络异常，请重试" : "Network error — please retry",
        "error"
      );
      return false;
    }
  }

  async function handleDeleteTodoLog(todoId: string, logId: string) {
    setTodos((prev) =>
      prev.map((todo) =>
        todo.id === todoId
          ? {
              ...todo,
              logs: (todo.logs || []).filter((l) => l.id !== logId),
            }
          : todo
      )
    );
    try {
      const res = await fetch(`/api/v1/todos/${todoId}/logs/${logId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        await refreshAll();
        toast(locale === "zh" ? "已删除工作日志" : "Worklog deleted", "info");
      } else {
        await refreshAll();
        toast(
          locale === "zh" ? "删除工作日志失败" : "Failed to delete worklog",
          "error"
        );
      }
    } catch {
      await refreshAll();
      toast(
        locale === "zh" ? "删除工作日志失败" : "Failed to delete worklog",
        "error"
      );
    }
  }

  async function handleDeleteTodo(id: string) {
    const res = await fetch(`/api/v1/todos/${id}`, { method: "DELETE" });
    if (res.ok) {
      await refreshAll();
      toast(locale === "zh" ? "已删除" : "Deleted", "info");
    }
  }

  async function handleCreateProject(input: {
    name: string;
    description: string;
    color: string;
  }) {
    const res = await fetch("/api/v1/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (res.ok) {
      await refreshAll();
      toast(locale === "zh" ? "项目已创建" : "Project created");
    }
  }

  async function handleUpdateProject(
    id: string,
    patch: Partial<{
      name: string;
      description: string;
      color: string;
      status: "active" | "archived";
    }>
  ) {
    const res = await fetch(`/api/v1/projects/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      await refreshAll();
      toast(locale === "zh" ? "项目已更新" : "Project updated");
    }
  }

  async function handleDeleteProject(id: string) {
    const res = await fetch(`/api/v1/projects/${id}`, { method: "DELETE" });
    if (res.ok) {
      await refreshAll();
      toast(locale === "zh" ? "项目已删除" : "Project deleted", "info");
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  const selectedTodo = todos.find((t) => t.id === selectedTodoId) ?? null;
  const selectedIdea = ideas.find((i) => i.id === selectedIdeaId) ?? null;

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: "today", label: copy.nav.today, icon: Sparkles },
    { id: "schedule", label: copy.nav.schedule, icon: CalendarDays },
    {
      id: "inbox",
      label: copy.nav.inbox,
      icon: Lightbulb,
      badge: ideas.filter((i) => i.status === "inbox").length,
    },
    {
      id: "tasks",
      label: copy.nav.tasks,
      icon: CheckSquare,
      badge: todos.filter((t) => t.status !== "done").length,
    },
    { id: "projects", label: copy.nav.projects, icon: FolderKanban },
    { id: "activity", label: copy.nav.activity, icon: Activity },
    { id: "agents", label: copy.nav.agents, icon: Bot },
  ];

  const mobileNavItems = navItems.filter(
    (n) => n.id !== "projects" && n.id !== "activity"
  );

  return (
    <div className="surface-canvas flex min-h-dvh flex-col md:flex-row">
      {/* Desktop Compact Monochrome Sidebar */}
      <aside className="surface-sidebar hidden w-[232px] shrink-0 flex-col border-r border-[var(--border-hairline)] p-3.5 md:sticky md:top-0 md:flex md:h-dvh md:overflow-y-auto">
        <div className="mb-4 flex items-center justify-between px-1.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]">
              <span className="font-mono-meta text-[11px] font-semibold">
                &gt;_
              </span>
            </div>
            <div className="min-w-0">
              <div className="font-editorial truncate text-xl leading-none text-[var(--text-primary)]">
                {copy.appName}
              </div>
              <div className="font-mono-meta mt-0.5 truncate text-[10px] text-[var(--text-muted)]">
                {copy.appSubtitle}
              </div>
            </div>
          </div>
        </div>

        {/* Cmd+K Search Trigger */}
        <button
          onClick={() => setPaletteOpen(true)}
          className="mb-3.5 flex h-8 items-center justify-between rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 text-xs text-[var(--text-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-secondary)]"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{copy.common.searchCmd}</span>
          </span>
          <kbd className="font-mono-meta rounded border border-[var(--border-hairline)] px-1 py-0.5 text-[10px]">
            ⌘K
          </kbd>
        </button>

        {/* Nav List with 2px Left Bending/Sliding Rail */}
        <nav className="flex-1 space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  if (item.id === "tasks") setTaskProjectFilter("all");
                  setActiveTab(item.id);
                }}
                className={`relative flex h-8 w-full items-center justify-between rounded-md px-2.5 text-[13px] transition ${
                  active
                    ? "bg-[var(--bg-active)] font-medium text-[var(--text-primary)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="desktop-nav-rail"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    className="absolute top-1.5 bottom-1.5 left-0 w-[2px] rounded-full bg-[var(--text-primary)]"
                  />
                )}
                <span className="relative z-10 flex items-center gap-2.5 truncate">
                  <Icon
                    className={`h-3.5 w-3.5 shrink-0 ${
                      active
                        ? "text-[var(--text-primary)]"
                        : "text-[var(--text-muted)]"
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="font-mono-meta relative z-10 text-[11px] text-[var(--text-muted)]">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Footer Controls */}
        <div className="space-y-1.5 border-t border-[var(--border-hairline)] pt-3">
          <button
            onClick={() => {
              setCaptureMode("todo");
              setCaptureOpen(true);
            }}
            className="btn-secondary flex h-8 w-full items-center justify-between rounded-md px-2.5 text-xs font-medium"
          >
            <span className="flex items-center gap-1.5">
              <Plus className="h-3.5 w-3.5" />
              {copy.common.quickCapture}
            </span>
            <kbd className="font-mono-meta rounded border border-[var(--border-hairline)] px-1 text-[10px] text-[var(--text-muted)]">
              C
            </kbd>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              onClick={toggleLocale}
              className="btn-secondary flex h-7 flex-1 items-center justify-center gap-1.5 rounded-md px-2 text-[11px] font-medium text-[var(--text-secondary)]"
            >
              <Languages className="h-3 w-3" />
              {copy.common.langToggle}
            </button>

            {mounted && (
              <button
                onClick={() =>
                  setTheme(resolvedTheme === "dark" ? "light" : "dark")
                }
                className="btn-secondary flex h-7 w-8 items-center justify-center rounded-md text-[var(--text-secondary)]"
                title={copy.common.themeToggle}
              >
                {resolvedTheme === "dark" ? (
                  <Sun className="h-3.5 w-3.5 text-amber-400" />
                ) : (
                  <Moon className="h-3.5 w-3.5" />
                )}
              </button>
            )}
          </div>

          {authEnabled && (
            <button
              onClick={handleLogout}
              className="flex h-7 w-full items-center justify-center gap-1.5 rounded-md px-2 text-[11px] text-[var(--text-muted)] transition hover:bg-rose-500/10 hover:text-rose-500"
            >
              <LogOut className="h-3 w-3" />
              {copy.common.lockConsole}
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="surface-canvas pt-safe sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-2.5 md:hidden">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded border border-[var(--border-strong)] bg-[var(--bg-sidebar)]">
            <span className="font-mono-meta text-[10px] font-semibold">
              &gt;_
            </span>
          </div>
          <span className="font-editorial text-lg leading-none text-[var(--text-primary)]">
            {copy.appName}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => setActiveTab("projects")}
            className={`rounded-md p-1.5 transition ${
              activeTab === "projects"
                ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
                : "text-[var(--text-muted)]"
            }`}
            aria-label={copy.nav.projects}
          >
            <FolderKanban className="h-4 w-4" />
          </button>
          <button
            onClick={() => setActiveTab("activity")}
            className={`rounded-md p-1.5 transition ${
              activeTab === "activity"
                ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
                : "text-[var(--text-muted)]"
            }`}
            aria-label={copy.nav.activity}
          >
            <Activity className="h-4 w-4" />
          </button>
          <button
            onClick={() => setPaletteOpen(true)}
            className="rounded-md p-1.5 text-[var(--text-muted)]"
            aria-label="Search"
          >
            <Search className="h-4 w-4" />
          </button>
          <button
            onClick={toggleLocale}
            className="rounded-md border border-[var(--border-hairline)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
          >
            {copy.common.langToggle}
          </button>
          {mounted && (
            <button
              onClick={() =>
                setTheme(resolvedTheme === "dark" ? "light" : "dark")
              }
              className="rounded-md p-1.5 text-[var(--text-muted)]"
              aria-label={copy.common.themeToggle}
            >
              {resolvedTheme === "dark" ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          )}
        </div>
      </header>

      {/* Main Canvas */}
      <main
        ref={mainRef}
        className="flex-1 overflow-y-auto px-4 pt-5 pb-[calc(8.5rem+max(0.65rem,env(safe-area-inset-bottom)))] md:px-10 md:py-8"
      >
        <PullToRefreshIndicator {...ptr} copy={copy} />
        <div className="mx-auto max-w-5xl">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.17, ease: [0.22, 1, 0.36, 1] }}
            >
              {activeTab === "today" && (
                <TodayView
                  copy={copy}
                  locale={locale}
                  todos={todos}
                  ideas={ideas}
                  projects={projects}
                  activity={activity}
                  authEnabled={authEnabled}
                  onNavigate={setActiveTab}
                  onOpenScheduleDate={(dateStr, mode = "day") => {
                    setScheduleJump((prev) => ({
                      mode,
                      date: dateStr,
                      seq: (prev?.seq ?? 0) + 1,
                    }));
                    setActiveTab("schedule");
                  }}
                  onOpenCapture={(mode) => {
                    setCaptureMode(mode);
                    setCaptureOpen(true);
                  }}
                  onSelectTodo={(t) => {
                    setSelectedIdeaId(null);
                    setSelectedTodoId(t.id);
                  }}
                  onSelectIdea={(i) => {
                    setSelectedTodoId(null);
                    setSelectedIdeaId(i.id);
                  }}
                  onToggleTodoDone={handleToggleTodoDone}
                  onToggleSubtask={handleToggleSubtask}
                  onUpdateTodo={handleUpdateTodo}
                  onCreateTodo={handleCreateTodo}
                  onPromoteIdea={handlePromoteIdea}
                />
              )}

              {activeTab === "schedule" && (
                <ScheduleView
                  copy={copy}
                  locale={locale}
                  todos={todos}
                  projects={projects}
                  initialMode={scheduleJump?.mode}
                  initialDate={scheduleJump?.date}
                  jumpSeq={scheduleJump?.seq}
                  onSelectTodo={(t) => {
                    setSelectedIdeaId(null);
                    setSelectedTodoId(t.id);
                  }}
                  onToggleTodoDone={handleToggleTodoDone}
                  onToggleSubtask={handleToggleSubtask}
                  onUpdateTodo={handleUpdateTodo}
                  onCreateTodo={handleCreateTodo}
                />
              )}

              {activeTab === "inbox" && (
                <InboxView
                  copy={copy}
                  locale={locale}
                  ideas={ideas}
                  onQuickAddIdea={handleQuickAddIdea}
                  onSelectIdea={(i) => {
                    setSelectedTodoId(null);
                    setSelectedIdeaId(i.id);
                  }}
                  onPromoteIdea={handlePromoteIdea}
                  onTogglePin={(idea) =>
                    handleUpdateIdea(idea.id, { pinned: !idea.pinned })
                  }
                  onArchiveIdea={(id) =>
                    handleUpdateIdea(id, { status: "archived" })
                  }
                />
              )}

              {activeTab === "tasks" && (
                <TasksView
                  copy={copy}
                  locale={locale}
                  todos={todos}
                  projects={projects}
                  initialProjectFilter={taskProjectFilter}
                  onSelectTodo={(t) => {
                    setSelectedIdeaId(null);
                    setSelectedTodoId(t.id);
                  }}
                  onToggleTodoDone={handleToggleTodoDone}
                  onToggleSubtask={handleToggleSubtask}
                  onChangeTodoStatus={(id, status) =>
                    handleUpdateTodo(id, { status })
                  }
                  onReorderTodos={handleReorderTodos}
                  onOpenCaptureTodo={() => {
                    setCaptureMode("todo");
                    setCaptureOpen(true);
                  }}
                />
              )}

              {activeTab === "projects" && (
                <ProjectsView
                  copy={copy}
                  projects={projects}
                  onCreateProject={handleCreateProject}
                  onUpdateProject={handleUpdateProject}
                  onDeleteProject={handleDeleteProject}
                  onOpenProjectTasks={(projectId) => {
                    setTaskProjectFilter(projectId);
                    setActiveTab("tasks");
                  }}
                />
              )}

              {activeTab === "activity" && (
                <ActivityView
                  copy={copy}
                  locale={locale}
                  activity={activity}
                />
              )}

              {activeTab === "agents" && (
                <AgentBridgeView
                  copy={copy}
                  locale={locale}
                  authEnabled={authEnabled}
                  passwordManagedByEnv={initialData.passwordManagedByEnv}
                  refreshTick={refreshTick}
                  onAuthConfigChanged={setAuthEnabled}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      {/* Mobile Floating Monochrome Quick Capture Button */}
      <button
        onClick={() => {
          setCaptureMode(activeTab === "inbox" ? "idea" : "todo");
          setCaptureOpen(true);
        }}
        className="btn-primary fixed right-[calc(1rem+env(safe-area-inset-right))] bottom-[calc(4.5rem+max(0.65rem,env(safe-area-inset-bottom)))] z-40 flex h-11 w-11 items-center justify-center rounded-full shadow-lg transition active:scale-95 md:hidden"
        aria-label={copy.common.quickCapture}
      >
        <Plus className="h-5 w-5" />
      </button>

      {/* Mobile Bottom Navigation */}
      <nav className="surface-canvas pb-safe fixed right-0 bottom-0 left-0 z-30 flex items-center justify-around border-t border-[var(--border-hairline)] px-1 pt-1 md:hidden">
        {mobileNavItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className="relative flex flex-1 flex-col items-center gap-0.5 py-1.5 text-[10px] font-medium"
            >
              {active && (
                <motion.span
                  layoutId="mobile-nav-rail"
                  transition={{ type: "spring", stiffness: 440, damping: 34 }}
                  className="absolute top-0 right-4 left-4 h-[2px] rounded-full bg-[var(--text-primary)]"
                />
              )}
              <Icon
                className={`h-4 w-4 transition ${
                  active
                    ? "text-[var(--text-primary)]"
                    : "text-[var(--text-muted)]"
                }`}
              />
              <span
                className={`truncate ${
                  active
                    ? "text-[var(--text-primary)]"
                    : "text-[var(--text-muted)]"
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Modals & Inspector Drawer */}
      <CommandPalette
        open={paletteOpen}
        locale={locale}
        onClose={() => setPaletteOpen(false)}
        todos={todos}
        ideas={ideas}
        projects={projects}
        onNavigate={setActiveTab}
        onOpenCapture={(mode) => {
          setCaptureMode(mode);
          setCaptureOpen(true);
        }}
        onSelectTodo={(t) => {
          setSelectedIdeaId(null);
          setSelectedTodoId(t.id);
        }}
        onSelectIdea={(i) => {
          setSelectedTodoId(null);
          setSelectedIdeaId(i.id);
        }}
      />

      <QuickCaptureModal
        open={captureOpen}
        locale={locale}
        initialMode={captureMode}
        projects={projects}
        onClose={() => setCaptureOpen(false)}
        onCreateIdea={handleCreateIdea}
        onCreateTodo={handleCreateTodo}
      />

      <DetailDrawer
        locale={locale}
        copy={copy}
        selectedTodo={selectedTodo}
        selectedIdea={selectedIdea}
        projects={projects}
        onClose={() => {
          setSelectedTodoId(null);
          setSelectedIdeaId(null);
        }}
        onUpdateTodo={handleUpdateTodo}
        onAddTodoLog={handleAddTodoLog}
        onDeleteTodoLog={handleDeleteTodoLog}
        onDeleteTodo={handleDeleteTodo}
        onUpdateIdea={handleUpdateIdea}
        onPromoteIdea={handlePromoteIdea}
        onDeleteIdea={handleDeleteIdea}
      />
    </div>
  );
}
