"use client";

import { FileSearch, ListChecks, LoaderCircle } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { type Clash, findClashes } from "@/lib/clashes.ts";
import type { Decision } from "@/lib/db.ts";
import { health } from "@/lib/health.ts";
import { isAllowed, modelName } from "@/lib/models.ts";
import { findProject } from "@/lib/projects.ts";
import type { Change, Note, Snapshot, Task } from "@/lib/types.ts";
import { ChangeCard } from "./ChangeCard.tsx";
import { ClashCard } from "./ClashCard.tsx";
import { Composer } from "./Composer.tsx";
import { type Filter, Sidebar } from "./Sidebar.tsx";
import { Tracker } from "./Tracker.tsx";

const MODEL_KEY = "snag-model";

/** Calls our API. Both routes answer with the project's latest data, or an error we can show. */
async function post(path: string, body: object): Promise<Snapshot> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Can't reach Snag. Is the server running?");
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error ?? "Something went wrong. Try again.");
  return result;
}

type Props = { projectId: string; saved: Snapshot; today: string; defaultModel: string };

export function Workspace({ projectId, saved, today, defaultModel }: Props) {
  const [{ tasks, dependencies, notes }, setData] = useState(saved);
  const [text, setText] = useState("");
  const [sending, setSending] = useState<string | null>(null); // the note being read right now
  const [saving, setSaving] = useState(false); // applying, rejecting or resetting
  const [updated, setUpdated] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("All tasks");
  const [model, setModel] = useState(defaultModel);
  const end = useRef<HTMLDivElement>(null);

  // Worked out from the tasks every time, so a clash disappears as soon as the dates are fixed.
  const clashes = findClashes(tasks, dependencies);

  useEffect(() => {
    const remembered = localStorage.getItem(MODEL_KEY);
    if (isAllowed(remembered)) setModel(remembered);
  }, []);

  // The braces matter: scrollIntoView returns a promise in newer browsers, and React expects no return value.
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [notes.length, clashes.length, sending, error]);

  function chooseModel(id: string) {
    setModel(id);
    localStorage.setItem(MODEL_KEY, id);
  }

  async function send() {
    const note = text;
    setSending(note);
    setText("");
    setError(null);
    try {
      setData(await post("/api/notes", { project: projectId, text: note, model }));
    } catch (problem) {
      setText(note); // hand the note back so nothing has to be retyped
      setError((problem as Error).message);
    } finally {
      setSending(null);
    }
  }

  async function decide(changes: Change[], decision: Decision) {
    setSaving(true);
    setError(null);
    try {
      const changeIds = changes.map((c) => c.id);
      const latest = await post("/api/apply", { project: projectId, changeIds, decision });
      setData(latest);
      // Read the task ids from the reply, because a new task only gets its id when it is applied.
      const decided = latest.notes.flatMap((note) => note.changes).filter((c) => changeIds.includes(c.id));
      setUpdated(decision === "apply" ? decided.flatMap((c) => c.task_id ?? []) : []);
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function reset() {
    setSaving(true);
    setError(null);
    try {
      setData(await post("/api/reset", { project: projectId }));
      setUpdated([]);
      setFilter("All tasks");
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const busy = saving || sending !== null;
  const rows = tasks.map((task) => ({ task, state: health(task, clashes, today) }));
  const count = (state: string) => rows.filter((row) => row.state === state).length;
  const pending = new Set(
    notes.flatMap((note) => note.changes).filter((c) => c.state === "proposed").flatMap((c) => c.task_id ?? []),
  );

  return (
    <div className="grid grid-cols-1 gap-3 p-3 lg:h-dvh lg:grid-cols-[220px_minmax(0,1.25fr)_minmax(0,1fr)]">
      <Sidebar
        projectId={projectId}
        filter={filter}
        onFilter={setFilter}
        onReset={reset}
        busy={busy}
        counts={{ "All tasks": tasks.length, "At risk": count("At risk"), Blocked: count("Blocked"), Done: count("Done") }}
      />

      <main className="flex h-[80dvh] min-h-0 flex-col rounded-[20px] border border-line bg-white lg:h-auto">
        <header className="flex h-16 shrink-0 items-center border-b border-line px-5">
          <h2 className="text-xl font-semibold">Site updates</h2>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6" aria-live="polite">
          <div className="mx-auto max-w-2xl space-y-8">
            {notes.length === 0 && !sending && (
              <div className="py-16 text-center">
                <p className="text-lg font-medium">What’s happening on site?</p>
                <p className="mx-auto mt-1 max-w-sm text-soft">
                  Paste a message from the team. Snag suggests the tracker updates, and you approve them.
                </p>
              </div>
            )}

            {notes.map((note) => (
              <NoteThread
                key={note.id}
                note={note}
                tasks={tasks}
                clashes={clashes.filter((clash) => causedBy(clash, notes) === note.id)}
                busy={busy}
                onDecide={decide}
              />
            ))}

            {sending && (
              <div className="space-y-4">
                <Bubble>{sending}</Bubble>
                <Pill icon={<LoaderCircle size={16} className="animate-spin" aria-hidden />}>Reading note</Pill>
              </div>
            )}
            {error && <p role="alert" className="rounded-xl border border-[#f0cfcc] bg-[#fcefee] px-4 py-3 text-[#a03329]">{error}</p>}
            <div ref={end} />
          </div>
        </div>

        <div className="shrink-0 px-4 pb-4">
          <Composer
            placeholder={notes.at(-1)?.questions.length ? "Reply, or paste another update" : "Paste a site update"}
            samples={findProject(projectId)?.samples ?? []}
            text={text} onText={setText} onSend={send} onError={setError}
            busy={busy} model={model} onModel={chooseModel}
          />
        </div>
      </main>

      <Tracker
        rows={filter === "All tasks" ? rows : rows.filter((row) => row.state === filter)}
        clashes={clashes} pending={pending} updated={updated} onHighlighted={() => setUpdated([])} today={today} filter={filter}
      />
    </div>
  );
}

/** The latest note that changed either side of a clash, so each warning appears once, where it began. */
function causedBy({ task, needs }: Clash, notes: Note[]): number | undefined {
  return notes.findLast((note) => note.changes.some(
    (c) => c.state === "applied" && (c.task_id === task.id || c.task_id === needs.id),
  ))?.id;
}

type ThreadProps = {
  note: Note;
  tasks: Task[];
  clashes: Clash[];
  busy: boolean;
  onDecide: (changes: Change[], decision: Decision) => void;
};

function NoteThread({ note, tasks, clashes, busy, onDecide }: ThreadProps) {
  const { changes, questions, dropped } = note;
  return (
    <article className="space-y-4">
      <Bubble>{note.text}</Bubble>
      <div className="flex flex-wrap items-center gap-2">
        <Pill icon={<FileSearch size={16} strokeWidth={1.75} aria-hidden />}>Read note</Pill>
        <Pill icon={<ListChecks size={16} strokeWidth={1.75} aria-hidden />}>Checked tracker</Pill>
      </div>

      {changes.length > 0 && <ChangeCard changes={changes} tasks={tasks} busy={busy} onDecide={onDecide} />}
      {clashes.map((clash) => <ClashCard key={clash.task.id + clash.needs.id} clash={clash} />)}
      {changes.length === 0 && questions.length === 0 && <p>Nothing in this note changes the tracker.</p>}

      {questions.length > 0 && (
        <div>
          <p className="font-medium">Snag needs to know</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {questions.map((question) => <li key={question}>{question}</li>)}
          </ul>
        </div>
      )}
      {dropped.length > 0 && (
        <div className="text-soft">
          <p>Discarded because {dropped.length === 1 ? "it" : "they"} failed a check:</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {dropped.map((d, i) => <li key={i}>{d.what}. {d.reason}.</li>)}
          </ul>
        </div>
      )}
      <p className="text-[13px] text-soft tabular-nums">
        {modelName(note.model)} · {(note.ms / 1000).toFixed(1)}s · ${note.cost.toFixed(5)}
      </p>
    </article>
  );
}

function Bubble({ children }: { children: ReactNode }) {
  return (
    <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md border border-line bg-panel px-4 py-3 leading-6 wrap-anywhere whitespace-pre-wrap">
      {children}
    </p>
  );
}

function Pill({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="surface-light inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-soft">
      {icon} {children}
    </span>
  );
}
