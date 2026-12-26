import { AiError } from "@/lib/ai.ts";
import { today } from "@/lib/dates.ts";
import { getSnapshot, saveNote } from "@/lib/db.ts";
import { extractChanges } from "@/lib/extract.ts";
import { isAllowed } from "@/lib/models.ts";
import { findProject } from "@/lib/projects.ts";

const MAX_LENGTH = 4000;
const REMEMBERED = 3; // how many earlier notes the AI sees

const refuse = (error: string, status = 400) => Response.json({ error }, { status });

/** Note in, proposed changes out. Nothing in the tracker changes here. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  const project = findProject(body?.project);

  if (!project) return refuse("That project doesn't exist.");
  if (!text) return refuse("Write a note first.");
  if (text.length > MAX_LENGTH) return refuse(`Keep notes under ${MAX_LENGTH.toLocaleString("en")} characters.`);
  if (!isAllowed(body.model)) return refuse("Choose a model from the list.");

  try {
    // The note is saved only after the AI answers, so a failure never leaves a half-finished note.
    const { tasks, notes } = await getSnapshot(project.id);
    const result = await extractChanges(text, tasks, body.model, today(), notes.slice(-REMEMBERED));
    await saveNote(project.id, { text, model: body.model, ...result });
    return Response.json(await getSnapshot(project.id));
  } catch (error) {
    if (error instanceof AiError) return refuse(error.message, 502);
    console.error(error);
    return refuse("Something went wrong on our side. Your note wasn't saved.", 500);
  }
}
