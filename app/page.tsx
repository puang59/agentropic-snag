import { Workspace } from "@/components/Workspace.tsx";
import { today } from "@/lib/dates.ts";
import { getSnapshot } from "@/lib/db.ts";
import { defaultModel } from "@/lib/models.ts";
import { findProject, PROJECTS } from "@/lib/projects.ts";

export default async function Page({ searchParams }: { searchParams: Promise<{ project?: string | string[] }> }) {
  const project = findProject((await searchParams).project) ?? PROJECTS[0];

  // The key gives each project its own fresh screen when you switch.
  return (
    <Workspace
      key={project.id}
      projectId={project.id}
      saved={await getSnapshot(project.id)}
      today={today()}
      defaultModel={defaultModel()}
    />
  );
}
