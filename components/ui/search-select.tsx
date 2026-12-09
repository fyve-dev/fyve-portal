"use client";

import { Check, ChevronDown, Search, X } from "lucide-react";
import { useDeferredValue, useId, useMemo, useState, type ReactNode } from "react";
import { cn, normalize } from "@/lib/utils";
import { Dialog } from "./dialog";

export type SearchOption = { value: string; label: string; hint?: string; icon?: ReactNode };

/**
 * Selector con búsqueda para listas largas (catálogos de proveedores, productos…).
 * En iPad un <select> nativo con 40 opciones es lento de recorrer: aquí se toca,
 * aparece una hoja con el teclado listo y filas grandes de 52 px.
 */
export function SearchSelect({
  value,
  onChange,
  options,
  label,
  placeholder = "Elegir…",
  searchPlaceholder = "Buscar",
  name,
  required,
  disabled,
  className,
  id,
}: {
  value: string;
  onChange: (value: string) => void;
  options: SearchOption[];
  /** Título de la hoja y nombre accesible del botón. */
  label: string;
  placeholder?: string;
  searchPlaceholder?: string;
  /** Si se da, envía el valor en formularios nativos. */
  name?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query);
  const listId = useId();
  const selected = options.find((o) => o.value === value);

  const filtered = useMemo(() => {
    const nq = normalize(q.trim());
    if (!nq) return options;
    return options.filter((o) => normalize(`${o.label} ${o.hint ?? ""}`).includes(nq));
  }, [options, q]);

  const choose = (v: string) => {
    onChange(v);
    setOpen(false);
  };

  return (
    <>
      {name && <input type="hidden" name={name} value={value} required={required} />}
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => {
          setQuery("");
          setOpen(true);
        }}
        aria-haspopup="dialog"
        aria-label={selected ? `${label}: ${selected.label}` : label}
        className={cn(
          "pressable flex h-12 w-full items-center gap-2 rounded-xl bg-surface px-3.5 text-left text-[17px] ring-1 ring-line ring-inset",
          "hover:ring-ink/20 focus-visible:ring-2 focus-visible:ring-brand-500 disabled:bg-canvas disabled:text-ink-3",
          className,
        )}
      >
        {selected?.icon}
        <span className={cn("min-w-0 flex-1 truncate", !selected && "text-ink-3")}>{selected?.label ?? placeholder}</span>
        <ChevronDown className="size-5 shrink-0 text-ink-3" />
      </button>

      <Dialog open={open} onClose={() => setOpen(false)} title={label} className="flex max-h-[min(40rem,80dvh)] flex-col">
        <div className="relative mb-3 shrink-0">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            aria-controls={listId}
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            onKeyDown={(e) => {
              if (e.key === "Enter" && filtered.length === 1) {
                e.preventDefault();
                choose(filtered[0].value);
              }
            }}
            className="h-12 w-full rounded-xl bg-ink/[0.05] pr-11 pl-11 text-[17px] placeholder:text-ink-3 focus:bg-surface focus:ring-2 focus:ring-brand-500 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Borrar búsqueda"
              className="pressable absolute top-1/2 right-0.5 grid size-11 -translate-y-1/2 place-items-center rounded-full text-ink-3 hover:text-ink"
            >
              <X className="size-5" />
            </button>
          )}
        </div>
        <ul id={listId} role="listbox" aria-label={label} className="-mx-2 min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {filtered.length === 0 && <li className="px-4 py-10 text-center text-ink-3">Sin resultados para “{query}”</li>}
          {filtered.map((o) => {
            const isSel = o.value === value;
            return (
              <li key={o.value} role="option" aria-selected={isSel}>
                <button
                  type="button"
                  onClick={() => choose(o.value)}
                  className={cn(
                    "pressable flex min-h-13 w-full items-center gap-3 rounded-xl px-3 py-2 text-left",
                    isSel ? "bg-brand-50 text-brand-700" : "hover:bg-ink/[0.04] active:bg-ink/[0.08]",
                  )}
                >
                  {o.icon}
                  <span className="min-w-0 flex-1">
                    <span className="block text-[17px] leading-snug font-medium">{o.label}</span>
                    {o.hint && <span className="block text-sm text-ink-3">{o.hint}</span>}
                  </span>
                  {isSel && <Check className="size-5 shrink-0" />}
                </button>
              </li>
            );
          })}
        </ul>
      </Dialog>
    </>
  );
}
