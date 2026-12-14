import type { Subtask, TodoDTO } from "@/types/console";

/**
 * Return subtasks scheduled on a specific YYYY-MM-DD date, sorted by dueTime ascending (untimed last).
 */
export function getSubtasksForDate(todo: TodoDTO, dateStr: string): Subtask[] {
  return todo.subtasks
    .filter((s) => s.dueDate === dateStr)
    .sort((a, b) => {
      if (a.dueTime && b.dueTime) return a.dueTime.localeCompare(b.dueTime);
      if (a.dueTime) return -1;
      if (b.dueTime) return 1;
      return 0;
    });
}

/**
 * Return incomplete subtasks whose independent dueDate is strictly before todayStr.
 */
export function getOverdueSubtasks(todo: TodoDTO, todayStr: string): Subtask[] {
  return todo.subtasks.filter(
    (s) => !s.done && Boolean(s.dueDate) && s.dueDate! < todayStr
  );
}

/**
 * Return unique YYYY-MM-DD dates where either the day-level parent todo or any of its subtasks is scheduled.
 */
export function getTodoScheduledDates(todo: TodoDTO): string[] {
  const dates = new Set<string>();
  if (todo.periodType === "day" && todo.dueDate) {
    dates.add(todo.dueDate);
  }
  for (const s of todo.subtasks) {
    if (s.dueDate) {
      dates.add(s.dueDate);
    }
  }
  return Array.from(dates).sort();
}

/**
 * Check whether a todo belongs on a given date either via its own day dueDate or via any scheduled subtask.
 */
export function isTodoScheduledOnDate(todo: TodoDTO, dateStr: string): boolean {
  if (todo.periodType === "day" && todo.dueDate === dateStr) return true;
  return todo.subtasks.some((s) => s.dueDate === dateStr);
}

/**
 * Check whether a todo should appear in Today's view (isToday / due today / any subtask due today).
 */
export function isTodoActiveForToday(todo: TodoDTO, todayStr: string): boolean {
  if (todo.periodType === "day" && (todo.isToday || todo.dueDate === todayStr)) {
    return true;
  }
  return todo.subtasks.some((s) => s.dueDate === todayStr);
}

/**
 * Check whether an unfinished todo has an overdue parent date or any overdue undone subtask.
 */
export function isTodoOverdue(todo: TodoDTO, todayStr: string): boolean {
  if (todo.status === "done") return false;
  if (todo.periodType === "day" && todo.dueDate !== null && todo.dueDate < todayStr) {
    return true;
  }
  return todo.subtasks.some(
    (s) => !s.done && Boolean(s.dueDate) && s.dueDate! < todayStr
  );
}

/**
 * Resolve the earliest HH:mm time for a todo on dateStr (considering parent time if due on dateStr and any matching subtasks).
 */
export function getEffectiveTimeForDate(
  todo: TodoDTO,
  dateStr: string
): string | null {
  const times: string[] = [];
  if (todo.dueDate === dateStr && todo.dueTime) {
    times.push(todo.dueTime);
  }
  for (const s of todo.subtasks) {
    if (s.dueDate === dateStr && s.dueTime) {
      times.push(s.dueTime);
    }
  }
  if (times.length === 0) return null;
  times.sort();
  return times[0]!;
}

/**
 * Summarize subtask counts, completion status, and upcoming/overdue dates.
 */
export function getSubtaskStats(todo: TodoDTO, todayStr: string) {
  const total = todo.subtasks.length;
  const done = todo.subtasks.filter((s) => s.done).length;
  const remaining = total - done;
  const allDone = total > 0 && done === total;
  const dueTodayCount = todo.subtasks.filter(
    (s) => !s.done && s.dueDate === todayStr
  ).length;
  const overdueCount = todo.subtasks.filter(
    (s) => !s.done && Boolean(s.dueDate) && s.dueDate! < todayStr
  ).length;
  const upcomingDates = todo.subtasks
    .filter((s) => !s.done && Boolean(s.dueDate))
    .map((s) => s.dueDate!)
    .sort();
  const nextDueDate = upcomingDates[0] ?? null;

  return {
    total,
    done,
    remaining,
    allDone,
    dueTodayCount,
    overdueCount,
    nextDueDate,
  };
}
