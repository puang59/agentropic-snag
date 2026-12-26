import { mkdirSync } from "node:fs";
import { type Client, createClient, type InStatement, type InValue, type Transaction } from "@libsql/client";
import { today } from "./dates.ts";
import { type Project, PROJECTS, sampleTasks } from "./projects.ts";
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

/** A SQLite file on your laptop, or a hosted Turso database (also SQLite) when its address is set. */
function connect(): Client {
  const url = process.env.TURSO_DATABASE_URL;
  if (url) return createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });

  // Vercel's servers can't keep files, so a local database would fail there.
  if (process.env.VERCEL) throw new Error("No database: add Turso in Vercel's Storage tab, then redeploy.");

  mkdirSync("data", { recursive: true });
  return createClient({ url: "file:data/snag.db" });
}

async function open(): Promise<Client> {
  const client = connect();
  await client.executeMultiple(SCHEMA);
  const { rows } = await client.execute("SELECT count(*) AS count FROM tasks");
  if (rows[0].count === 0) await seed(client);
  return client;
}

// Next.js reloads modules in development, so the connection is kept on globalThis.
const store = globalThis as { snagClient?: Promise<Client> };

function db(): Promise<Client> {
  store.snagClient ??= open().catch((error) => {
    store.snagClient = undefined; // try again on the next request
    throw error;
  });
  return store.snagClient;
}

/** The statements that create one sample project. IGNORE makes them safe if two servers start at once. */
function insertSamples(project: Project): InStatement[] {
  return [
    ...sampleTasks(project, today()).map((t) => ({
      sql: `INSERT OR IGNORE INTO tasks (id, project_id, title, area, owner, due_date, status, blocker)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [t.id, project.id, t.title, t.area, t.owner, t.due_date, t.status, t.blocker],
    })),
    ...project.dependencies.map((d) => ({
      sql: "INSERT OR IGNORE INTO dependencies (task_id, needs_id, reason) VALUES (?, ?, ?)",
      args: [d.task_id, d.needs_id, d.reason],
    })),
  ];
}

// A batch is saved all together or not at all.
async function seed(client: Client) {
  await client.batch(PROJECTS.flatMap(insertSamples), "write");
}

/**
 * Puts one project back to its sample tasks. Its notes are moved aside rather than deleted, so their ids are
 * never reused: a stale browser tab can't approve a change it isn't showing.
 */
export async function resetProject(project: Project) {
  const args = [project.id];
  const ownTasks = "(SELECT id FROM tasks WHERE project_id = ?)";
  await (await db()).batch([
    { sql: `UPDATE changes SET task_id = NULL WHERE task_id IN ${ownTasks}`, args },
    { sql: "UPDATE notes SET project_id = 'archived-' || project_id WHERE project_id = ?", args },
    { sql: `DELETE FROM dependencies WHERE task_id IN ${ownTasks}`, args },
    { sql: "DELETE FROM tasks WHERE project_id = ?", args },
    ...insertSamples(project),
  ], "write");
}

/** Runs everything in `work`, or nothing if any part fails. */
async function transaction(work: (tx: Transaction) => Promise<void>) {
  const tx = await (await db()).transaction("write");
  try {
    await work(tx);
    await tx.commit();
  } finally {
    tx.close(); // undoes the work if it wasn't committed
  }
}

export async function getSnapshot(projectId: string): Promise<Snapshot> {
  // One batch means one trip to the database, and all four answers describe the same moment.
  const results = await (await db()).batch([
    "SELECT id, title, area, owner, due_date, status, blocker FROM tasks WHERE project_id = ? ORDER BY id",
    "SELECT d.* FROM dependencies d JOIN tasks t ON t.id = d.task_id WHERE t.project_id = ?",
    "SELECT c.* FROM changes c JOIN notes n ON n.id = c.note_id WHERE n.project_id = ? ORDER BY c.id",
    "SELECT id, text, created_at, model, ms, cost, questions, dropped FROM notes WHERE project_id = ? ORDER BY id",
  ].map((sql) => ({ sql, args: [projectId] })), "read");

  // React only accepts plain objects, so each database row is copied into one.
  const [tasks, dependencies, changes, notes] = results.map(({ rows }) => rows.map((row) => ({ ...row }) as unknown)) as
    [Task[], Dependency[], Change[], (Omit<Note, "questions" | "dropped" | "changes"> & { questions: string; dropped: string })[]];

  return {
    tasks,
    dependencies,
    notes: notes.map((note) => ({
      ...note,
      questions: JSON.parse(note.questions),
      dropped: JSON.parse(note.dropped),
      changes: changes.filter((change) => change.note_id === note.id),
    })),
  };
}

export type NewNote = Omit<Note, "id" | "created_at" | "changes"> & {
  changes: Omit<Change, "id" | "note_id" | "state">[];
};

/** Saves a note with its proposed changes. The tasks themselves are not touched. */
export async function saveNote(projectId: string, note: NewNote) {
  await transaction(async (tx) => {
    const { lastInsertRowid } = await tx.execute({
      sql: "INSERT INTO notes (project_id, text, created_at, model, ms, cost, questions, dropped) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      args: [
        projectId, note.text, new Date().toISOString(), note.model, note.ms, note.cost,
        JSON.stringify(note.questions), JSON.stringify(note.dropped),
      ],
    });
    if (note.changes.length === 0) return;
    await tx.batch(note.changes.map((c) => ({
      sql: "INSERT INTO changes (note_id, task_id, field, old_value, new_value, quote) VALUES (?, ?, ?, ?, ?, ?)",
      args: [lastInsertRowid!, c.task_id, c.field, c.old_value, c.new_value, c.quote],
    })));
  });
}

/** Adds a task using the project's next free id, for example W11 after W10. */
async function addTask(tx: Transaction, projectId: string, task: NewTask): Promise<string> {
  const { rows } = await tx.execute({ sql: "SELECT id FROM tasks WHERE project_id = ?", args: [projectId] });
  const ids = rows.map((row) => String(row.id));
  const next = Math.max(...ids.map((id) => Number(id.slice(1)))) + 1;
  const id = ids[0][0] + String(next).padStart(2, "0");
  await tx.execute({
    sql: "INSERT INTO tasks (id, project_id, title, area, owner, due_date, status) VALUES (?, ?, ?, ?, ?, ?, ?)",
    args: [id, projectId, task.title, task.area, task.owner, task.due_date, task.status],
  });
  return id;
}

export type Decision = "apply" | "reject";

/**
 * The only place that edits a task, and it runs only when a person clicks Apply or Reject.
 * Changes that were already decided are skipped, so a double click is harmless.
 */
export async function decideChanges(projectId: string, changeIds: number[], decision: Decision) {
  await transaction(async (tx) => {
    const run = (sql: string, ...args: InValue[]) => tx.execute({ sql, args });

    for (const id of changeIds) {
      const { rows } = await run(`
        SELECT c.* FROM changes c JOIN notes n ON n.id = c.note_id
        WHERE c.id = ? AND c.state = 'proposed' AND n.project_id = ?
      `, id, projectId);
      const change = rows[0] as unknown as Change | undefined;
      if (!change) continue;

      if (decision === "reject") {
        await run("UPDATE changes SET state = 'rejected' WHERE id = ?", id);
        continue;
      }

      if (change.field === "new_task") {
        const taskId = await addTask(tx, projectId, JSON.parse(change.new_value));
        await run("UPDATE changes SET state = 'applied', task_id = ? WHERE id = ?", taskId, id);
        continue;
      }

      // `field` is safe to put in the SQL: the table only accepts known column names.
      const { field, task_id: taskId, new_value: value } = change;
      // Record what the tracker says right now, in case another note changed it since.
      await run(`UPDATE changes SET state = 'applied', old_value = (SELECT ${field} FROM tasks WHERE id = ?) WHERE id = ?`, taskId, id);
      await run(`UPDATE tasks SET ${field} = ? WHERE id = ?`, value, taskId);

      // Keep status and blocker in step: a task has a blocker only while it is blocked.
      if (field === "blocker") await run("UPDATE tasks SET status = 'blocked' WHERE id = ?", taskId);
      if (field === "status" && value !== "blocked") await run("UPDATE tasks SET blocker = NULL WHERE id = ?", taskId);
    }
  });
}
