import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { Locale, TodoPriority, TodoStatus } from "@/types/console";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getLocalTodayStr(): string {
  const d = new Date();
  return formatDateKey(d);
}

export function formatDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function parseDateKey(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

export function addDays(dateStr: string, delta: number): string {
  const d = parseDateKey(dateStr);
  d.setDate(d.getDate() + delta);
  return formatDateKey(d);
}

export function addMonths(monthStr: string, delta: number): string {
  const [y, m] = monthStr.split("-").map(Number);
  const d = new Date(y || 2026, (m || 1) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function getQuickDatePresets(locale: Locale) {
  const today = getLocalTodayStr();
  const tomorrow = addDays(today, 1);
  const d = parseDateKey(today);
  const dow = d.getDay(); // 0=Sun..6=Sat
  const daysUntilFri = dow <= 5 ? 5 - dow : 6;
  const thisFriday = addDays(today, daysUntilFri === 0 ? 7 : daysUntilFri);
  const daysUntilNextMon = dow === 0 ? 1 : 8 - dow;
  const nextMonday = addDays(today, daysUntilNextMon);

  return [
    {
      id: "today",
      label: locale === "zh" ? "今天" : "Today",
      date: today,
    },
    {
      id: "tomorrow",
      label: locale === "zh" ? "明天" : "Tomorrow",
      date: tomorrow,
    },
    {
      id: "friday",
      label: locale === "zh" ? "本周五" : "Fri",
      date: thisFriday,
    },
    {
      id: "monday",
      label: locale === "zh" ? "下周一" : "Next Mon",
      date: nextMonday,
    },
  ];
}

export function getSelectableYears(centerYear?: number): number[] {
  const currentYear = new Date().getFullYear();
  const minYear = Math.min(currentYear - 3, centerYear ?? currentYear);
  const maxYear = Math.max(currentYear + 7, centerYear ?? currentYear);
  const years: number[] = [];
  for (let y = minYear; y <= maxYear; y++) {
    years.push(y);
  }
  return years;
}

export function getMonthOptions(
  locale: Locale = "zh"
): Array<{ value: string; label: string }> {
  const enMonths = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  return Array.from({ length: 12 }, (_, idx) => {
    const mm = String(idx + 1).padStart(2, "0");
    return {
      value: mm,
      label: locale === "zh" ? `${idx + 1}月` : `${mm} · ${enMonths[idx]}`,
    };
  });
}

export function formatRelativeTime(ts: number, locale: Locale = "zh"): string {
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (locale === "en") {
    if (diffSec < 45) return "just now";
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24) return `${diffHour}h ago`;
    const diffDay = Math.floor(diffHour / 24);
    if (diffDay < 7) return `${diffDay}d ago`;
    const d = new Date(ts);
    return `${d.getMonth() + 1}/${d.getDate()}`;
  }
  if (diffSec < 45) return "刚刚";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}分钟前`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}小时前`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay}天前`;
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export function formatDateTime(ts: number, locale: Locale = "zh"): string {
  const d = new Date(ts);
  return d.toLocaleString(locale === "en" ? "en-US" : "zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const STATUS_META: Record<
  TodoStatus,
  { label: string; shortLabel: string; dotClass: string; badgeClass: string }
> = {
  backlog: {
    label: "待规划",
    shortLabel: "Backlog",
    dotClass: "bg-zinc-400",
    badgeClass:
      "bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-white/[0.05] dark:text-zinc-400 dark:border-white/10",
  },
  todo: {
    label: "待办",
    shortLabel: "Todo",
    dotClass: "bg-zinc-500 dark:bg-zinc-300",
    badgeClass:
      "bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-white/[0.06] dark:text-zinc-300 dark:border-white/10",
  },
  in_progress: {
    label: "进行中",
    shortLabel: "In Progress",
    dotClass: "bg-blue-500",
    badgeClass:
      "bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20",
  },
  blocked: {
    label: "阻塞中",
    shortLabel: "Blocked",
    dotClass: "bg-rose-500",
    badgeClass:
      "bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20",
  },
  done: {
    label: "已完成",
    shortLabel: "Done",
    dotClass: "bg-emerald-500",
    badgeClass:
      "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20",
  },
};

export const PRIORITY_META: Record<
  TodoPriority,
  { label: string; colorClass: string; badgeClass: string }
> = {
  urgent: {
    label: "紧急",
    colorClass: "text-rose-600 dark:text-rose-400",
    badgeClass:
      "bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20",
  },
  high: {
    label: "高",
    colorClass: "text-amber-600 dark:text-amber-400",
    badgeClass:
      "bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20",
  },
  medium: {
    label: "中",
    colorClass: "text-zinc-600 dark:text-zinc-400",
    badgeClass:
      "bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-white/[0.05] dark:text-zinc-400 dark:border-white/10",
  },
  low: {
    label: "低",
    colorClass: "text-zinc-500 dark:text-zinc-500",
    badgeClass:
      "bg-zinc-50 text-zinc-500 border-zinc-200/80 dark:bg-white/[0.03] dark:text-zinc-500 dark:border-white/8",
  },
};

export const PROJECT_COLORS = [
  "#18181b",
  "#3b82f6",
  "#10b981",
  "#d97706",
  "#e11d48",
  "#6366f1",
];

export function isAgentSource(source: string): boolean {
  const s = source.trim().toLowerCase();
  return Boolean(s && s !== "web" && s !== "user");
}
