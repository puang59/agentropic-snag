export const STATUSES = ["todo", "doing", "blocked", "done"] as const;
export const FIELDS = ["status", "due_date", "owner", "blocker"] as const;

export type Status = (typeof STATUSES)[number];
export type Field = (typeof FIELDS)[number];

export type Task = {
  id: string;
  title: string;
  area: string;
  owner: string;
  due_date: string; // YYYY-MM-DD
  status: Status;
  blocker: string | null;
};

/** `task_id` can only start once `needs_id` is finished, because of `reason`. */
export type Dependency = { task_id: string; needs_id: string; reason: string };

/** What we know about a task before it exists. It gets its id when someone applies it. */
export type NewTask = Omit<Task, "id" | "blocker">;

/**
 * One edit to one field of one task, with the words that justify it.
 * When `field` is "new_task", `new_value` holds a NewTask as JSON and `task_id` is null until it is applied.
 */
export type Change = {
  id: number;
  note_id: number;
  task_id: string | null;
  field: Field | "new_task";
  old_value: string | null;
  new_value: string;
  quote: string;
  state: "proposed" | "applied" | "rejected";
};

/** A change the AI suggested but our checks refused. */
export type Dropped = { what: string; reason: string };

export type Note = {
  id: number;
  text: string;
  created_at: string;
  model: string;
  ms: number;
  cost: number;
  questions: string[];
  dropped: Dropped[];
  changes: Change[];
};

/** Everything the screen shows for one project. Every API call returns a fresh copy. */
export type Snapshot = { tasks: Task[]; dependencies: Dependency[]; notes: Note[] };
