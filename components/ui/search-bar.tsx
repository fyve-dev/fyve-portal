"use client";

import { Search, X } from "lucide-react";
import { useRef, type ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Barra de búsqueda grande (48 px) con botón para borrar de 44 px. */
export function SearchBar({
  value,
  onChange,
  className,
  inputClassName,
  ...props
}: Omit<ComponentProps<"input">, "value" | "onChange"> & {
  value: string;
  onChange: (value: string) => void;
  inputClassName?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-ink-3" />
      <input
        ref={ref}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="search"
        className={cn(
          "h-12 w-full rounded-xl bg-surface pr-12 pl-11 text-[17px] shadow-[inset_0_1px_2px_rgb(0_0_0/0.05)] ring-1 ring-ink/[0.16] ring-inset placeholder:text-ink-3 focus:ring-2 focus:ring-brand-500 focus:outline-none [&::-webkit-search-cancel-button]:hidden",
          inputClassName,
        )}
        {...props}
      />
      {value && (
        <button
          type="button"
          onClick={() => {
            onChange("");
            ref.current?.focus();
          }}
          aria-label="Borrar búsqueda"
          className="pressable absolute top-1/2 right-0.5 grid size-11 -translate-y-1/2 place-items-center rounded-full text-ink-3 hover:text-ink"
        >
          <X className="size-5" />
        </button>
      )}
    </div>
  );
}
