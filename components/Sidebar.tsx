import { Check, ChevronsUpDown, CircleCheck, CircleSlash, ListTodo, RotateCcw, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { PROJECTS } from "@/lib/projects.ts";
import { Menu } from "./Menu.tsx";

export const FILTERS = ["All tasks", "At risk", "Blocked", "Done"] as const;
export type Filter = (typeof FILTERS)[number];

const ICONS = { "All tasks": ListTodo, "At risk": TriangleAlert, Blocked: CircleSlash, Done: CircleCheck };

type Props = {
  projectId: string;
  filter: Filter;
  counts: Record<Filter, number>;
  onFilter: (filter: Filter) => void;
  onReset: () => void;
  busy: boolean;
};

export function Sidebar({ projectId, filter, counts, onFilter, onReset, busy }: Props) {
  const router = useRouter();
  const projectName = PROJECTS.find((project) => project.id === projectId)?.name;

  return (
    <aside className="flex min-h-0 flex-col gap-6 px-2 py-4 lg:py-5">
      <h1 className="px-3 text-2xl font-semibold tracking-tight">snag.</h1>

      <nav aria-label="Filter tasks" className="flex gap-1 overflow-x-auto lg:flex-col">
        {FILTERS.map((name) => {
          const Icon = ICONS[name];
          const active = name === filter;
          return (
            <button
              key={name}
              type="button"
              aria-pressed={active}
              onClick={() => onFilter(name)}
              className={`flex h-10 shrink-0 items-center gap-3 rounded-xl px-3 whitespace-nowrap ${active ? "bg-[#dddde2] font-medium" : "text-soft hover:bg-black/4"}`}
            >
              <Icon size={18} strokeWidth={1.75} aria-hidden />
              {name}
              <span className="ml-auto pl-2 tabular-nums">{counts[name]}</span>
            </button>
          );
        })}
      </nav>

      <div className="space-y-1 lg:mt-auto">
        <Menu
          label="Project"
          variant="card"
          trigger={
            <>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] text-soft">Project</span>
                <span className="block font-medium text-balance wrap-anywhere">
                  {projectName}
                </span>
              </span>
              <ChevronsUpDown size={16} className="shrink-0 text-soft" aria-hidden />
            </>
          }
          items={PROJECTS.map((project) => ({
            key: project.id,
            selected: project.id === projectId,
            onSelect: () => router.push(`/?project=${project.id}`),
            content: (
              <span className="flex items-center gap-2">
                <span className="min-w-0 flex-1 font-medium">{project.name}</span>
                {project.id === projectId && <Check size={16} className="shrink-0" aria-hidden />}
              </span>
            ),
          }))}
        />
        {/* A menu with one item, so resetting always takes a second, deliberate click. */}
        <Menu
          label="Reset sample data"
          variant="plain"
          disabled={busy}
          trigger={<><RotateCcw size={16} strokeWidth={1.75} aria-hidden /> Reset sample data</>}
          items={[{
            key: "reset",
            onSelect: onReset,
            content: (
              <>
                <span className="block font-medium text-[#a03329]">Reset {projectName}</span>
                <span className="block text-[13px] text-soft">
                  Clears its messages and puts every task back, for everyone using this link.
                </span>
              </>
            ),
          }]}
        />
      </div>
    </aside>
  );
}
