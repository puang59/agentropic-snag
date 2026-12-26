import { type ComponentProps, type ReactNode, useId, useRef } from "react";
import { Button } from "./Button.tsx";

type Item = { key: string; content: ReactNode; selected?: boolean; onSelect: () => void };
type Props = Pick<ComponentProps<typeof Button>, "disabled" | "variant"> & {
  trigger: ReactNode;
  label: string;
  items: Item[];
  alignEnd?: boolean;
};

/** A button with a pop-up list. The browser's popover handles Escape and clicks outside. */
export function Menu({ trigger, label, items, alignEnd, disabled, variant }: Props) {
  const id = useId();
  const anchor = `--menu-${id.replace(/[^a-zA-Z0-9]/g, "")}`;
  const popover = useRef<HTMLDivElement>(null);

  return (
    <>
      {/* The menu is anchored to this wrapper, not the button: the button shrinks when pressed and would drag the menu with it. */}
      <div className="flex" style={{ anchorName: anchor }}>
        <Button popoverTarget={id} disabled={disabled} variant={variant}>{trigger}</Button>
      </div>
      <div
        ref={popover}
        id={id}
        popover="auto"
        aria-label={label}
        style={{ positionAnchor: anchor }}
        data-align-end={alignEnd || undefined}
        className="menu max-h-[70dvh] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border border-edge bg-white p-1.5 text-ink shadow-xl shadow-black/10"
      >
        {items.map((item) => (
          <button
            key={item.key}
            type="button"
            aria-current={item.selected || undefined}
            onClick={() => {
              item.onSelect();
              popover.current?.hidePopover();
            }}
            className="block w-full rounded-xl px-3 py-2 text-left hover:bg-panel focus-visible:bg-panel"
          >
            {item.content}
          </button>
        ))}
      </div>
    </>
  );
}
