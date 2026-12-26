import { shortDate } from "./dates.ts";
import type { Dependency, Task } from "./types.ts";

export type Clash = { task: Task; needs: Task; reason: string };

/** Plain date comparison, no AI: finds tasks planned before the work they depend on is finished. */
export function findClashes(tasks: Task[], dependencies: Dependency[]): Clash[] {
  const byId = new Map(tasks.map((task) => [task.id, task]));

  return dependencies.flatMap(({ task_id, needs_id, reason }) => {
    const task = byId.get(task_id);
    const needs = byId.get(needs_id);
    if (!task || !needs || needs.status === "done") return [];

    const tooEarly = task.status === "done" || task.due_date < needs.due_date;
    return tooEarly ? [{ task, needs, reason }] : [];
  });
}

export function describeClash({ task, needs }: Clash): string {
  const first = task.status === "done"
    ? `${task.title} is marked done`
    : `${task.title} is planned for ${shortDate(task.due_date)}`;
  return `${first}, but ${needs.title.toLowerCase()} isn’t due until ${shortDate(needs.due_date)}.`;
}
