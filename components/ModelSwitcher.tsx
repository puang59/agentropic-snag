import { Check, ChevronDown, Sparkles } from "lucide-react";
import { MODELS, modelName } from "@/lib/models.ts";
import { Menu } from "./Menu.tsx";

type Props = { model: string; onChange: (id: string) => void; disabled: boolean };

export function ModelSwitcher({ model, onChange, disabled }: Props) {
  return (
    <Menu
      label="AI model"
      disabled={disabled}
      trigger={
        <>
          <Sparkles size={16} strokeWidth={1.75} aria-hidden />
          <span className="sr-only">AI model: </span>
          {modelName(model)}
          <ChevronDown size={14} aria-hidden />
        </>
      }
      items={MODELS.map((m) => ({
        key: m.id,
        selected: m.id === model,
        onSelect: () => onChange(m.id),
        content: (
          <span className="flex items-start gap-2">
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{m.name}</span>
              <span className="block text-[13px] text-soft">{m.hint}</span>
              <span className="block text-[13px] text-soft tabular-nums">{m.price} per million tokens</span>
            </span>
            {m.id === model && <Check size={16} className="mt-1 shrink-0" aria-hidden />}
          </span>
        ),
      }))}
    />
  );
}
