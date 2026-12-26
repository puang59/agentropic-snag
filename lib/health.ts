import type { Clash } from "./clashes.ts";
import { daysBetween } from "./dates.ts";
import type { Task } from "./types.ts";

export type Health = "On track" | "At risk" | "Blocked" | "Done";

/** At risk means it clashes with another task, is overdue, or is due by tomorrow and not started. */
export function health(task: Task, clashes: Clash[], today: string): Health {
  if (task.status === "done") return "Done";
  if (task.status === "blocked") return "Blocked";
  if (clashes.some((clash) => clash.task.id === task.id)) return "At risk";

  const daysLeft = daysBetween(today, task.due_date);
  if (daysLeft < 0 || (daysLeft <= 1 && task.status === "todo")) return "At risk";
  return "On track";
}
