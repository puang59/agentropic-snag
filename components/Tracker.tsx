import { ChevronUp } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Clash } from "@/lib/clashes.ts";
import { shortDate } from "@/lib/dates.ts";
import type { Health } from "@/lib/health.ts";
import type { Task } from "@/lib/types.ts";

const BADGES: Record<Health, string> = {
  "On track": "border-[#cfe6d6] bg-[#eef8f1] text-[#2a6b42]",
  "At risk": "border-[#ecdcb8] bg-[#fbf5e6] text-[#7d5a12]",
  Blocked: "border-[#f0cfcc] bg-[#fcefee] text-[#a03329]",
  Done: "border-line bg-panel text-soft",
};

export type Row = { task: Task; state: Health };

type Props = {
  rows: Row[];
  clashes: Clash[];
  pending: Set<string>;
  updated: string[]; // tasks changed by the last Apply
  onHighlighted: () => void;
  today: string;
  filter: string;
};

export function Tracker({ rows, clashes, pending, updated, onHighlighted, today, filter }: Props) {
  const areas = [...new Set(rows.map(({ task }) => task.area))];
  const list = useRef<HTMLDivElement>(null);

  // Bring the first updated task into view. Scrolls only this panel, never the page.
  useEffect(() => {
    const row = list.current?.querySelector("[data-updated]");
    if (!list.current || !row) return;
    const offset = row.getBoundingClientRect().top - list.current.getBoundingClientRect().top;
    list.current.scrollBy({ top: offset - 48 });
  }, [updated]);

  return (
    <section aria-label="Tracker" className="flex min-h-0 flex-col rounded-[20px] bg-panel">
      <header className="flex h-16 shrink-0 items-center justify-between px-5">
        <h2 className="text-xl font-semibold">Tracker</h2>
        <p className="text-soft">Today is {shortDate(today)}</p>
      </header>

      <div ref={list} onAnimationEnd={onHighlighted} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 pb-4">
        {rows.length === 0 && <p className="px-6 py-16 text-center text-soft">No tasks are {filter.toLowerCase()} right now.</p>}

        {areas.map((area) => {
          const inArea = rows.filter(({ task }) => task.area === area);
          return (
            <details key={area} open className="group">
              <summary
                // A fast second click would otherwise select the text of the list below.
                onMouseDown={(event) => event.detail > 1 && event.preventDefault()}
                className="flex list-none items-center justify-between rounded-lg px-2 pb-2 text-soft select-none"
              >
                <span><span className="font-medium">{area}</span> · {inArea.length} {inArea.length === 1 ? "task" : "tasks"}</span>
                <ChevronUp size={16} className="group-not-open:rotate-180" aria-hidden />
              </summary>
              <ul className="divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-white">
                {inArea.map(({ task, state }) => {
                  const clash = clashes.find((c) => c.task.id === task.id);
                  return (
                    <li key={task.id} data-updated={updated.includes(task.id) || undefined} className="flex items-center gap-3 px-4 py-3 data-updated:just-updated">
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 font-medium wrap-anywhere" title={task.title}>{task.title}</p>
                        <p className="text-[14px] text-soft wrap-anywhere">
                          {task.owner} · {shortDate(task.due_date)}
                          {task.blocker && ` · ${task.blocker}`}
                        </p>
                        {clash && <p className="text-[14px] text-[#7d5a12] wrap-anywhere">Must wait for {clash.needs.title.toLowerCase()}</p>}
                      </div>
                      {pending.has(task.id) && (
                        <span className="size-2 shrink-0 rounded-full bg-[#5b6cf0]" role="img" aria-label="Has a proposed change" title="Has a proposed change" />
                      )}
                      <span className={`shrink-0 rounded-lg border px-2 py-0.5 text-[14px] font-medium whitespace-nowrap ${BADGES[state]}`}>{state}</span>
                    </li>
                  );
                })}
              </ul>
            </details>
          );
        })}
      </div>
    </section>
  );
}
