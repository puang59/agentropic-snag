import type { ComponentProps } from "react";

const STYLES = {
  light: "surface-light h-9 rounded-[11px] px-3 font-medium whitespace-nowrap",
  dark: "surface-dark h-9 rounded-[11px] px-3.5 font-medium whitespace-nowrap text-white",
  send: "surface-dark size-10 justify-center rounded-[13px] text-white",
  plain: "h-9 rounded-[11px] px-3 whitespace-nowrap text-soft hover:bg-black/4",
  card: "w-full rounded-xl bg-white px-4 py-3 text-left",
};

type Props = ComponentProps<"button"> & { variant?: keyof typeof STYLES };

export function Button({ variant = "light", className = "", ...props }: Props) {
  return (
    <button
      type="button"
      className={`pressable inline-flex shrink-0 items-center gap-2 disabled:cursor-not-allowed disabled:opacity-45 ${STYLES[variant]} ${className}`}
      {...props}
    />
  );
}
