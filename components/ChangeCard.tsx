import { ArrowRight, Check, X } from "lucide-react";
import { shortDate } from "@/lib/dates.ts";
import type { Decision } from "@/lib/db.ts";
import type { Change, Field, NewTask, Task } from "@/lib/types.ts";
import { Button } from "./Button.tsx";

const FIELD_NAMES: Record<Field, string> = { status: "Status", due_date: "Due", owner: "Owner", blocker: "Blocker" };
const STATUS_NAMES: Record<string, string> = { todo: "To do", doing: "In progress", blocked: "Blocked", done: "Done" };

function display(field: Field, value: string | null): string {
  if (!value) return "None";
  if (field === "status") return STATUS_NAMES[value];
  if (field === "due_date") return shortDate(value);
  return value;
}

/** The words shown for one row, whether it edits a task or adds one. */
function describe(change: Change, tasks: Task[]) {
  if (change.field === "new_task") {
    const task: NewTask = JSON.parse(change.new_value);
    const after = [STATUS_NAMES[task.status], task.owner, shortDate(task.due_date)].join(" · ");
    return { title: task.title, area: task.area, label: "New task", before: null, after };
  }

  const { field } = change;
  const task = tasks.find((t) => t.id === change.task_id);
  if (!task) return null;
  // An open change is compared with the tracker as it is now, which may have moved on since the note.
  const before = change.state === "proposed" ? task[field] : change.old_value;
  return { title: task.title, area: task.area, label: FIELD_NAMES[field], before: display(field, before), after: display(field, change.new_value) };
}

type Props = {
  changes: Change[];
  tasks: Task[];
  busy: boolean;
  onDecide: (changes: Change[], decision: Decision) => void;
};

export function ChangeCard({ changes, tasks, busy, onDecide }: Props) {
  const open = changes.filter((change) => change.state === "proposed");
  const applied = changes.filter((change) => change.state === "applied").length;

  return (
    <section className="enter rounded-[22px] border border-edge bg-panel p-1.5 shadow-[0_2px_6px_-2px_rgb(24_24_27/0.1)]">
      <header className="flex items-center justify-between px-3 pt-2 pb-2.5">
        <h3 className="font-semibold">{open.length > 0 ? "Proposed changes" : "Changes reviewed"}</h3>
        <span className="text-soft tabular-nums">
          {open.length > 0 ? `${open.length} to review` : `${applied} of ${changes.length} applied`}
        </span>
      </header>

      <ul className="divide-y divide-line rounded-[17px] border border-line bg-white">
        {changes.map((change) => {
          const row = describe(change, tasks);
          if (!row) return null;
          return (
            <li key={change.id} className={`flex items-start gap-3 px-4 py-3.5 ${change.state === "rejected" ? "text-soft" : ""}`}>
              <div className="min-w-0 flex-1 wrap-anywhere">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <p className="font-medium">
                    {row.title} <span className="font-normal text-soft">· {row.area}</span>
                  </p>
                  <p className="flex flex-wrap items-center gap-1.5">
                    <span className="text-soft">{row.label}</span>
                    {row.before && (
                      <>
                        <span className="text-soft line-through">{row.before}</span>
                        <ArrowRight size={14} className="shrink-0 text-soft" aria-label="to" />
                      </>
                    )}
                    <span className="font-medium">{row.after}</span>
                  </p>
                </div>
                <blockquote className="mt-1.5 text-soft">“{change.quote}”</blockquote>
              </div>

              {change.state === "proposed" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onDecide([change], "reject")}
                  aria-label={`Reject: ${row.title}, ${row.label}`}
                  title="Reject this change"
                  className="-mt-1 -mr-2 grid size-8 shrink-0 place-items-center rounded-lg text-soft hover:bg-panel hover:text-ink"
                >
                  <X size={16} aria-hidden />
                </button>
              )}
              {change.state === "applied" && (
                <Check size={18} className="mt-0.5 shrink-0 text-[#2a6b42]" role="img" aria-label="Applied" />
              )}
              {change.state === "rejected" && <span className="shrink-0">Rejected</span>}
            </li>
          );
        })}
      </ul>

      {open.length > 0 && (
        <footer className="flex justify-end gap-2 px-1.5 pt-2.5 pb-1">
          <Button disabled={busy} onClick={() => onDecide(open, "reject")}>{open.length === 1 ? "Reject" : "Reject all"}</Button>
          <Button variant="dark" disabled={busy} onClick={() => onDecide(open, "apply")}>
            {open.length === 1 ? "Apply change" : `Apply ${open.length} changes`}
          </Button>
        </footer>
      )}
    </section>
  );
}
