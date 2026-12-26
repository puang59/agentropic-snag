import { ArrowUp, NotebookPen, Paperclip } from "lucide-react";
import { useRef } from "react";
import type { Project } from "@/lib/projects.ts";
import { Button } from "./Button.tsx";
import { Menu } from "./Menu.tsx";
import { ModelSwitcher } from "./ModelSwitcher.tsx";

type Props = {
  placeholder: string;
  samples: Project["samples"];
  text: string;
  onText: (text: string) => void;
  onSend: () => void;
  onError: (message: string) => void;
  busy: boolean;
  model: string;
  onModel: (id: string) => void;
};

export function Composer({ placeholder, samples, text, onText, onSend, onError, busy, model, onModel }: Props) {
  const file = useRef<HTMLInputElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const canSend = !busy && text.trim() !== "";

  function fill(value: string) {
    onText(value);
    input.current?.focus();
  }

  async function attach(picked: File | undefined) {
    if (!picked) return;
    if (!picked.name.toLowerCase().endsWith(".txt")) return onError("Only .txt files can be attached.");
    if (picked.size > 16_000) return onError("That file is too long for one note.");
    fill(await picked.text());
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (canSend) onSend();
      }}
      className="rounded-[22px] border border-line bg-linear-to-b from-[#f7f7fb] to-[#fbfbfc] p-1.5"
    >
      <div className="flex items-end gap-2 rounded-[17px] border border-line bg-white p-1.5 pl-4 shadow-[0_6px_14px_-6px_rgb(24_24_27/0.16)] focus-within:border-[#c4c4cd]">
        <textarea
          ref={input}
          value={text}
          onChange={(event) => onText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            if (canSend) onSend();
          }}
          rows={1}
          maxLength={4000}
          aria-label="Site update"
          placeholder={placeholder}
          className="field-sizing-content max-h-40 min-h-10 min-w-0 flex-1 resize-none py-2 leading-6 outline-none placeholder:text-soft"
        />
        <Button type="submit" variant="send" disabled={!canSend} aria-label="Read note">
          <ArrowUp size={20} aria-hidden />
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2 px-1.5 pt-3 pb-1.5">
        <ModelSwitcher model={model} onChange={onModel} disabled={busy} />
        <div className="ml-auto flex gap-2">
          <Menu
            label="Sample notes"
            alignEnd
            disabled={busy}
            trigger={<><NotebookPen size={16} strokeWidth={1.75} aria-hidden /> Sample notes</>}
            items={samples.map((sample) => ({
              key: sample.label,
              onSelect: () => fill(sample.text),
              content: (
                <>
                  <span className="block font-medium">{sample.label}</span>
                  <span className="block text-[13px] text-soft">{sample.text}</span>
                </>
              ),
            }))}
          />
          <Button onClick={() => file.current?.click()} disabled={busy}>
            <Paperclip size={16} strokeWidth={1.75} aria-hidden /> Attach
          </Button>
          <input
            ref={file}
            type="file"
            accept=".txt,text/plain"
            hidden
            onChange={(event) => {
              void attach(event.target.files?.[0]);
              event.target.value = ""; // lets the same file be picked twice
            }}
          />
        </div>
      </div>
    </form>
  );
}
