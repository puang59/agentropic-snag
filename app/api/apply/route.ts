import { z } from "zod";
import { decideChanges, getSnapshot } from "@/lib/db.ts";
import { findProject } from "@/lib/projects.ts";

const Body = z.object({
  project: z.string(),
  changeIds: z.array(z.int()).min(1).max(200),
  decision: z.enum(["apply", "reject"]),
});

/** Records a person's decision and updates the tracker. */
export async function POST(request: Request) {
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success || !findProject(body.data.project)) {
    return Response.json({ error: "That request wasn't valid." }, { status: 400 });
  }
  const { project, changeIds, decision } = body.data;
  try {
    await decideChanges(project, changeIds, decision);
    return Response.json(await getSnapshot(project));
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Something went wrong on our side. Nothing was changed." }, { status: 500 });
  }
}
