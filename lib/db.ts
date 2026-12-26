import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { today } from "./dates.ts";
import { PROJECTS, sampleTasks } from "./projects.ts";
import type { Change, Dependency, NewTask, Note, Snapshot, Task } from "./types.ts";

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    title TEXT NOT NULL,
    area TEXT NOT NULL,
    owner TEXT NOT NULL,
    due_date TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('todo', 'doing', 'blocked', 'done')),
    blocker TEXT
  );
  CREATE TABLE IF NOT EXISTS dependencies (
    task_id TEXT NOT NULL REFERENCES tasks(id),
    needs_id TEXT NOT NULL REFERENCES tasks(id),
    reason TEXT NOT NULL,
    PRIMARY KEY (task_id, needs_id)
  );
  CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY,
    project_id TEXT NOT NULL,
    text TEXT NOT NULL,
    created_at TEXT NOT NULL,
    model TEXT NOT NULL,
    ms INTEGER NOT NULL,
    cost REAL NOT NULL,
    questions TEXT NOT NULL,
    dropped TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS changes (
    id INTEGER PRIMARY KEY,
    note_id INTEGER NOT NULL REFERENCES notes(id),
    task_id TEXT REFERENCES tasks(id),
    field TEXT NOT NULL CHECK (field IN ('status', 'due_date', 'owner', 'blocker', 'new_task')),
    old_value TEXT,
    new_value TEXT NOT NULL,
    quote TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'proposed' CHECK (state IN ('proposed', 'applied', 'rejected'))
  );
`;

// Next.js reloads modules in development, so the open connection is kept on globalThis.
const store = globalThis as { snagDb?: DatabaseSync };

function db(): DatabaseSync {
  if (store.snagDb) return store.snagDb;

  const path = process.env.SNAG_DB || "data/snag.db";
  mkdirSync(dirname(path), { recursive: true });
  const conn = new DatabaseSync(path);
  conn.exec(SCHEMA);
  store.snagDb = conn;

  const { count } = conn.prepare("SELECT count(*) AS count FROM tasks").get() as { count: number };
  if (count === 0) seed(conn);
  return conn;
}

/** Runs everything in `work`, or nothing if any part fails. */
function transaction<T>(conn: DatabaseSync, work: () => T): T {
  conn.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    conn.exec("COMMIT");
    return result;
  } catch (error) {
    conn.exec("ROLLBACK");
    throw error;
  }
}

function seed(conn: DatabaseSync) {
  const task = conn.prepare(
    "INSERT INTO tasks (id, project_id, title, area, owner, due_date, status, blocker) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  );
  const dependency = conn.prepare("INSERT INTO dependencies (task_id, needs_id, reason) VALUES (?, ?, ?)");
  transaction(conn, () => {
    for (const project of PROJECTS) {
      for (const t of sampleTasks(project, today())) {
        task.run(t.id, project.id, t.title, t.area, t.owner, t.due_date, t.status, t.blocker);
      }
      for (const d of project.dependencies) dependency.run(d.task_id, d.needs_id, d.reason);
    }
  });
}

/** Reads rows as plain objects, because React refuses the special ones SQLite returns. */
function all<T>(sql: string, ...values: string[]): T[] {
  return db().prepare(sql).all(...values).map((row) => ({ ...row }) as T);
}

export function getTasks(projectId: string): Task[] {
  return all("SELECT id, title, area, owner, due_date, status, blocker FROM tasks WHERE project_id = ? ORDER BY id", projectId);
}

export function getSnapshot(projectId: string): Snapshot {
  const dependencies = all<Dependency>(
    "SELECT d.* FROM dependencies d JOIN tasks t ON t.id = d.task_id WHERE t.project_id = ?", projectId,
  );
  const changes = all<Change>(
    "SELECT c.* FROM changes c JOIN notes n ON n.id = c.note_id WHERE n.project_id = ? ORDER BY c.id", projectId,
  );
  const notes = all<Omit<Note, "questions" | "dropped" | "changes"> & { questions: string; dropped: string }>(
    "SELECT id, text, created_at, model, ms, cost, questions, dropped FROM notes WHERE project_id = ? ORDER BY id", projectId,
  ).map((row) => ({
    ...row,
    questions: JSON.parse(row.questions),
    dropped: JSON.parse(row.dropped),
    changes: changes.filter((change) => change.note_id === row.id),
  }));
  return { tasks: getTasks(projectId), dependencies, notes };
}

export type NewNote = Omit<Note, "id" | "created_at" | "changes"> & {
  changes: Omit<Change, "id" | "note_id" | "state">[];
};

/** Saves a note with its proposed changes. The tasks themselves are not touched. */
export function saveNote(projectId: string, note: NewNote) {
  const conn = db();
  transaction(conn, () => {
    const { lastInsertRowid } = conn.prepare(
      "INSERT INTO notes (project_id, text, created_at, model, ms, cost, questions, dropped) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    ).run(
      projectId, note.text, new Date().toISOString(), note.model, note.ms, note.cost,
      JSON.stringify(note.questions), JSON.stringify(note.dropped),
    );
    const insert = conn.prepare(
      "INSERT INTO changes (note_id, task_id, field, old_value, new_value, quote) VALUES (?, ?, ?, ?, ?, ?)",
    );
    for (const c of note.changes) {
      insert.run(lastInsertRowid, c.task_id, c.field, c.old_value, c.new_value, c.quote);
    }
  });
}

/** Adds a task using the project's next free id, for example W11 after W10. */
function addTask(conn: DatabaseSync, projectId: string, task: NewTask): string {
  const ids = getTasks(projectId).map((t) => t.id);
  const next = Math.max(...ids.map((id) => Number(id.slice(1)))) + 1;
  const id = ids[0][0] + String(next).padStart(2, "0");
  conn.prepare(
    "INSERT INTO tasks (id, project_id, title, area, owner, due_date, status) VALUES (?, ?, ?, ?, ?, ?, ?)",
  ).run(id, projectId, task.title, task.area, task.owner, task.due_date, task.status);
  return id;
}

export type Decision = "apply" | "reject";

/**
 * The only place that edits a task, and it runs only when a person clicks Apply or Reject.
 * Changes that were already decided are skipped, so a double click is harmless.
 */
export function decideChanges(projectId: string, changeIds: number[], decision: Decision) {
  const conn = db();
  const find = conn.prepare(`
    SELECT c.* FROM changes c JOIN notes n ON n.id = c.note_id
    WHERE c.id = ? AND c.state = 'proposed' AND n.project_id = ?
  `);
  transaction(conn, () => {
    for (const id of changeIds) {
      const change = find.get(id, projectId) as Change | undefined;
      if (!change) continue;

      if (decision === "reject") {
        conn.prepare("UPDATE changes SET state = 'rejected' WHERE id = ?").run(id);
        continue;
      }

      if (change.field === "new_task") {
        const taskId = addTask(conn, projectId, JSON.parse(change.new_value));
        conn.prepare("UPDATE changes SET state = 'applied', task_id = ? WHERE id = ?").run(taskId, id);
        continue;
      }

      // `field` is safe to put in the SQL: the table only accepts four known column names.
      const { field, task_id: taskId, new_value: value } = change;
      // Record what the tracker says right now, in case another note changed it since.
      conn.prepare(`
        UPDATE changes SET state = 'applied', old_value = (SELECT ${field} FROM tasks WHERE id = ?) WHERE id = ?
      `).run(taskId, id);
      conn.prepare(`UPDATE tasks SET ${field} = ? WHERE id = ?`).run(value, taskId);

      // Keep status and blocker in step: a task has a blocker only while it is blocked.
      if (field === "blocker") conn.prepare("UPDATE tasks SET status = 'blocked' WHERE id = ?").run(taskId);
      if (field === "status" && value !== "blocked") conn.prepare("UPDATE tasks SET blocker = NULL WHERE id = ?").run(taskId);
    }
  });
}
