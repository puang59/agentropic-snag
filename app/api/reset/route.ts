import { getSnapshot, resetProject } from "@/lib/db.ts";
import { findProject } from "@/lib/projects.ts";

/** Restores one project's sample tasks and clears its notes. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const project = findProject(body?.project);
  if (!project) return Response.json({ error: "That project doesn't exist." }, { status: 400 });

  try {
    await resetProject(project);
    return Response.json(await getSnapshot(project.id));
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Something went wrong on our side. Nothing was reset." }, { status: 500 });
  }
}
