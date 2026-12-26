import { TriangleAlert } from "lucide-react";
import { type Clash, describeClash } from "@/lib/clashes.ts";

export function ClashCard({ clash }: { clash: Clash }) {
  return (
    <section role="status" className="enter flex gap-3 rounded-[18px] border border-[#ecdcb8] bg-[#fbf5e6] px-4 py-3.5 text-[#5f440c]">
      <TriangleAlert size={18} className="mt-0.5 shrink-0" aria-hidden />
      <div className="min-w-0 wrap-anywhere">
        <h3 className="font-semibold">Clash: {clash.task.area}</h3>
        <p className="mt-0.5">{describeClash(clash)} {clash.reason}</p>
      </div>
    </section>
  );
}
