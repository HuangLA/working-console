"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  Bot,
  CalendarDays,
  CheckSquare,
  FolderKanban,
  Lightbulb,
  Moon,
  Plus,
  Search,
  Sparkles,
  Sun,
} from "lucide-react";
import { useTheme } from "next-themes";
import type {
  IdeaDTO,
  Locale,
  NavTab,
  ProjectDTO,
  TodoDTO,
} from "@/types/console";

interface CommandPaletteProps {
  open: boolean;
  locale: Locale;
  onClose: () => void;
  todos: TodoDTO[];
  ideas: IdeaDTO[];
  projects: ProjectDTO[];
  onNavigate: (tab: NavTab) => void;
  onOpenCapture: (mode: "idea" | "todo") => void;
  onSelectTodo: (todo: TodoDTO) => void;
  onSelectIdea: (idea: IdeaDTO) => void;
}

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  sublabel?: string;
  icon: React.ReactNode;
  action: () => void;
}

export function CommandPalette({
  open,
  locale,
  onClose,
  todos,
  ideas,
  onNavigate,
  onOpenCapture,
  onSelectTodo,
  onSelectIdea,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const { resolvedTheme, setTheme } = useTheme();
  const isZh = locale === "zh";

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIndex(0);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const actionGroup = isZh ? "快捷操作" : "Actions";
    const navGroup = isZh ? "页面导航" : "Navigation";
    const todoGroup = isZh ? "任务" : "Tasks";
    const ideaGroup = isZh ? "灵感" : "Ideas";

    const actions: PaletteItem[] = [
      {
        id: "act-new-idea",
        group: actionGroup,
        label: isZh ? "快速记一条灵感 (Idea)" : "Capture a Quick Idea",
        sublabel: isZh ? "存入灵感收件箱" : "Add directly to Idea Inbox",
        icon: <Lightbulb className="h-4 w-4 text-amber-500" />,
        action: () => {
          onClose();
          onOpenCapture("idea");
        },
      },
      {
        id: "act-new-todo",
        group: actionGroup,
        label: isZh ? "新建一条任务 / 日程" : "Create a New Task / Goal",
        sublabel: isZh
          ? "支持设置年月日、时间点与进度"
          : "With Day/Month/Year date & time",
        icon: <Plus className="h-4 w-4 text-[var(--text-primary)]" />,
        action: () => {
          onClose();
          onOpenCapture("todo");
        },
      },
      {
        id: "act-theme",
        group: actionGroup,
        label:
          resolvedTheme === "dark"
            ? isZh
              ? "切换为浅色主题"
              : "Switch to Light Theme"
            : isZh
              ? "切换为深色主题"
              : "Switch to Dark Theme",
        icon:
          resolvedTheme === "dark" ? (
            <Sun className="h-4 w-4 text-amber-500" />
          ) : (
            <Moon className="h-4 w-4 text-[var(--text-secondary)]" />
          ),
        action: () => {
          setTheme(resolvedTheme === "dark" ? "light" : "dark");
          onClose();
        },
      },
    ];

    const navs: PaletteItem[] = [
      {
        id: "nav-today",
        group: navGroup,
        label: isZh ? "前往 今日工作台" : "Go to Today",
        icon: <Sparkles className="h-4 w-4 text-[var(--text-muted)]" />,
        action: () => {
          onNavigate("today");
          onClose();
        },
      },
      {
        id: "nav-schedule",
        group: navGroup,
        label: isZh ? "前往 日程规划 (年 / 月 / 日)" : "Go to Schedule (D / M / Y)",
        icon: <CalendarDays className="h-4 w-4 text-[var(--text-muted)]" />,
        action: () => {
          onNavigate("schedule");
          onClose();
        },
      },
      {
        id: "nav-inbox",
        group: navGroup,
        label: isZh ? "前往 灵感收件箱" : "Go to Idea Inbox",
        icon: <Lightbulb className="h-4 w-4 text-[var(--text-muted)]" />,
        action: () => {
          onNavigate("inbox");
          onClose();
        },
      },
      {
        id: "nav-tasks",
        group: navGroup,
        label: isZh ? "前往 任务与进度" : "Go to Tasks",
        icon: <CheckSquare className="h-4 w-4 text-[var(--text-muted)]" />,
        action: () => {
          onNavigate("tasks");
          onClose();
        },
      },
      {
        id: "nav-projects",
        group: navGroup,
        label: isZh ? "前往 项目管理" : "Go to Projects",
        icon: <FolderKanban className="h-4 w-4 text-[var(--text-muted)]" />,
        action: () => {
          onNavigate("projects");
          onClose();
        },
      },
      {
        id: "nav-activity",
        group: navGroup,
        label: isZh ? "前往 协同动态" : "Go to Activity",
        icon: <Activity className="h-4 w-4 text-[var(--text-muted)]" />,
        action: () => {
          onNavigate("activity");
          onClose();
        },
      },
      {
        id: "nav-agents",
        group: navGroup,
        label: isZh ? "前往 Agent 与安全中心" : "Go to Agent & Security",
        icon: <Bot className="h-4 w-4 text-[var(--text-muted)]" />,
        action: () => {
          onNavigate("agents");
          onClose();
        },
      },
    ];

    const todoItems: PaletteItem[] = todos
      .filter(
        (t) =>
          !q ||
          t.title.toLowerCase().includes(q) ||
          t.tags.some((tag) => tag.toLowerCase().includes(q))
      )
      .slice(0, 6)
      .map((t) => ({
        id: `todo-${t.id}`,
        group: todoGroup,
        label: t.title,
        sublabel: `${t.periodKey || t.dueDate || "—"} · ${t.progress}%${
          t.source !== "web" ? ` · via ${t.source}` : ""
        }`,
        icon: <CheckSquare className="h-4 w-4 text-[var(--text-muted)]" />,
        action: () => {
          onSelectTodo(t);
          onClose();
        },
      }));

    const ideaItems: PaletteItem[] = ideas
      .filter(
        (i) =>
          i.status === "inbox" &&
          (!q ||
            i.title.toLowerCase().includes(q) ||
            i.content.toLowerCase().includes(q))
      )
      .slice(0, 5)
      .map((i) => ({
        id: `idea-${i.id}`,
        group: ideaGroup,
        label: i.title,
        sublabel: i.source !== "web" ? `via ${i.source}` : "Inbox",
        icon: <Lightbulb className="h-4 w-4 text-amber-500" />,
        action: () => {
          onSelectIdea(i);
          onClose();
        },
      }));

    const combined = [...actions, ...navs, ...todoItems, ...ideaItems];
    if (!q) return combined;
    return combined.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.sublabel && item.sublabel.toLowerCase().includes(q))
    );
  }, [
    query,
    todos,
    ideas,
    resolvedTheme,
    isZh,
    onClose,
    onNavigate,
    onOpenCapture,
    onSelectIdea,
    onSelectTodo,
    setTheme,
  ]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((i) => (items.length ? (i + 1) % items.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((i) =>
          items.length ? (i - 1 + items.length) % items.length : 0
        );
      } else if (e.key === "Enter" && items[selectedIndex]) {
        e.preventDefault();
        items[selectedIndex].action();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, items, selectedIndex, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/35 px-4 pt-[13vh] backdrop-blur-[2px]"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -6 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-2xl"
          >
            <div className="flex items-center gap-2.5 border-b border-[var(--border-hairline)] px-3.5 py-2.5">
              <Search className="h-4 w-4 text-[var(--text-muted)]" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  isZh
                    ? "输入命令、搜索任务或灵感..."
                    : "Type a command, search tasks or ideas..."
                }
                className="w-full bg-transparent text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <kbd className="font-mono-meta rounded border border-[var(--border-hairline)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                ESC
              </kbd>
            </div>

            <div className="max-h-[52vh] overflow-y-auto p-1.5">
              {items.length === 0 ? (
                <div className="py-10 text-center text-xs text-[var(--text-muted)]">
                  {isZh ? "没有匹配的操作或条目" : "No matching commands"}
                </div>
              ) : (
                items.map((item, idx) => {
                  const active = idx === selectedIndex;
                  return (
                    <button
                      key={item.id}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={item.action}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left transition ${
                        active
                          ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
                          : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="shrink-0">{item.icon}</span>
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-medium">
                            {item.label}
                          </div>
                          {item.sublabel && (
                            <div className="font-mono-meta truncate text-[11px] text-[var(--text-muted)]">
                              {item.sublabel}
                            </div>
                          )}
                        </div>
                      </div>
                      <span className="ml-2 shrink-0 text-[10px] font-medium text-[var(--text-muted)]">
                        {item.group}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
