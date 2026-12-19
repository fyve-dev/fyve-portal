"use client";

import { CircleCheckBig, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Input, Textarea } from "./field";

/** Explicación de algo que no se cumplió: qué pasó y qué se hizo. Las dos son obligatorias. */
export type Note = { observation: string; correctiveAction: string };
export const EMPTY_NOTE: Note = { observation: "", correctiveAction: "" };

function noteErrors(n: Note | undefined): Partial<Note> {
  return {
    ...(n?.observation.trim() ? {} : { observation: "Describe qué pasó" }),
    ...(n?.correctiveAction.trim() ? {} : { correctiveAction: "Escribe la acción correctiva" }),
  };
}

/** ¿Falta algo en la explicación? */
export function noteBlocker(n: Note | undefined): string | null {
  const e = noteErrors(n);
  return e.observation ?? e.correctiveAction ?? null;
}

export function IssueNoteCard({
  children,
  subject,
  note,
  showErrors,
  actions,
  placeholder,
  onChange,
}: {
  /** Qué no se cumplió, en una frase. */
  children: ReactNode;
  /** Nombre de lo que se explica (para lectores de pantalla). */
  subject: string;
  note: Note;
  showErrors: boolean;
  /** Acciones frecuentes: un toque las escribe en el campo. */
  actions: readonly string[];
  placeholder: string;
  onChange: (patch: Partial<Note>) => void;
}) {
  const { observation: noteError, correctiveAction: actionError } = showErrors ? noteErrors(note) : {};
  return (
    <div className="grid gap-4 rounded-2xl bg-red-50 p-4 ring-1 ring-red-200 sm:p-5">
      <p className="flex items-start gap-2.5 text-[17px] font-medium text-red-800">
        <TriangleAlert className="mt-0.5 size-5 shrink-0" />
        <span>{children}</span>
      </p>
      <label className="grid gap-1.5">
        <span className="text-[15px] font-medium text-ink">¿Qué pasó? (obligatorio)</span>
        <Textarea
          value={note.observation}
          onChange={(e) => onChange({ observation: e.target.value })}
          maxLength={500}
          placeholder={placeholder}
          className="min-h-20"
          aria-invalid={!!noteError}
          aria-describedby={noteError ? "note-error" : undefined}
        />
        {noteError && <FieldError id="note-error">{noteError}</FieldError>}
      </label>
      <div className="grid gap-1.5">
        <span className="text-[15px] font-medium text-ink">Acción correctiva (obligatorio)</span>
        <div className="flex flex-wrap gap-2">
          {actions.map((a) => {
            const on = note.correctiveAction === a;
            return (
              <button
                key={a}
                type="button"
                aria-pressed={on}
                onClick={() => onChange({ correctiveAction: on ? "" : a })}
                className={cn(
                  "pressable min-h-11 rounded-full px-3.5 text-[15px] font-medium",
                  on ? "bg-ink text-white" : "bg-surface text-ink ring-1 ring-line ring-inset hover:bg-canvas",
                )}
              >
                {a}
              </button>
            );
          })}
        </div>
        <Input
          value={note.correctiveAction}
          onChange={(e) => onChange({ correctiveAction: e.target.value })}
          maxLength={500}
          placeholder="O escribe la acción tomada"
          aria-label={`Acción correctiva de ${subject}`}
          aria-invalid={!!actionError}
          aria-describedby={actionError ? "action-error" : undefined}
        />
        {actionError && <FieldError id="action-error">{actionError}</FieldError>}
      </div>
    </div>
  );
}

function FieldError({ id, children }: { id: string; children: string }) {
  return (
    <span id={id} role="alert" className="flex items-center gap-1.5 text-[15px] font-medium text-red-700">
      <TriangleAlert className="size-4 shrink-0" /> {children}
    </span>
  );
}

/** Lo que hay que explicar: verde = explicado, gris = falta. Toca para ir. */
export function IssueChips({ label, items, current, onSelect }: { label: string; items: { id: string; label: string; done: boolean }[]; current: number; onSelect: (index: number) => void }) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label={label}>
      {items.map((i, n) => (
        <li key={i.id} className="min-w-0">
          <button
            type="button"
            onClick={() => onSelect(n)}
            aria-current={n === current ? "true" : undefined}
            className={cn(
              "pressable flex h-11 max-w-full items-center gap-1.5 rounded-full px-3.5 text-[15px] font-medium",
              n === current && "ring-2 ring-ink ring-offset-2 ring-offset-canvas",
              i.done ? "bg-brand-500 text-white" : "bg-ink/[0.07] text-ink-2",
            )}
          >
            <span className="truncate">{i.label}</span>
            {i.done && <CircleCheckBig className="size-4 shrink-0" />}
          </button>
        </li>
      ))}
    </ul>
  );
}
