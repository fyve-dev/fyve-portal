"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "./button";

/**
 * Diálogo modal sobre <dialog> nativo (foco atrapado, Esc y top-layer gratis).
 * Entra y sale por el mismo camino; si se vuelve a abrir mientras se cierra,
 * se cancela la salida sin parpadeo.
 * Un campo con `data-autofocus` recibe el foco al abrir.
 * `dismissible={false}` bloquea Esc / clic fuera (p. ej. mientras se sube un archivo).
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  wide,
  dismissible = true,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  wide?: boolean;
  dismissible?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // Mantiene el contenido montado durante la animación de salida.
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open) {
      el.removeAttribute("data-closing");
      if (!el.open) {
        el.showModal();
        // showModal() enfoca el primer botón (Cerrar); un campo marcado con data-autofocus recibe el foco
        // para que el teclado salga listo para escribir (autoFocus de React corre antes de abrir).
        el.querySelector<HTMLElement>("[data-autofocus]")?.focus();
      }
      return;
    }
    if (!el.open) return;
    el.setAttribute("data-closing", "");
    const panel = el.querySelector(".sheet-panel");
    const finish = (e?: Event) => {
      if (e && e.target !== panel) return; // animaciones de hijos no cuentan
      if (!el.hasAttribute("data-closing")) return; // se reabrió a medio camino
      el.removeAttribute("data-closing");
      el.close();
      setMounted(false);
    };
    panel?.addEventListener("animationend", finish);
    const fallback = window.setTimeout(() => finish(), 260); // por si no hay animación
    return () => {
      panel?.removeEventListener("animationend", finish);
      window.clearTimeout(fallback);
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      style={wide ? { maxWidth: "min(48rem, calc(100vw - 2rem))" } : undefined}
      onCancel={(e) => {
        // Esc: animamos la salida nosotros en vez del cierre instantáneo del navegador.
        e.preventDefault();
        if (dismissible) onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current && dismissible) onClose();
      }}
    >
      {mounted && (
        <div className={cn("sheet-panel rounded-3xl bg-surface p-5 sm:p-7 shadow-[var(--shadow-pop)]", className)}>
          <div className="mb-5 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2>{title}</h2>
              {description && <p className="mt-1 text-[15px] text-pretty text-ink-2">{description}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={!dismissible}
              aria-label="Cerrar"
              className="pressable -mt-1.5 -mr-2.5 grid size-11 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-ink/[0.06] hover:text-ink active:bg-ink/10 disabled:opacity-40"
            >
              <X className="size-5" />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

/** Confirmación breve: título, consecuencia y dos acciones. La acción principal a la derecha. */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  tone = "primary",
  loading,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel: string;
  tone?: "primary" | "danger";
  loading?: boolean;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={title} description={description} dismissible={!loading}>
      <ConfirmActions onClose={onClose} onConfirm={onConfirm} confirmLabel={confirmLabel} tone={tone} loading={loading} />
    </Dialog>
  );
}

function ConfirmActions({
  onClose,
  onConfirm,
  confirmLabel,
  tone,
  loading,
}: {
  onClose: () => void;
  onConfirm: () => void;
  confirmLabel: string;
  tone: "primary" | "danger";
  loading?: boolean;
}) {
  return (
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      {/* En acciones destructivas el foco inicial va a "Cancelar" (Enter no destruye nada). */}
      <Button variant="secondary" onClick={onClose} disabled={loading} autoFocus={tone === "danger"}>
        Cancelar
      </Button>
      <Button variant={tone} onClick={onConfirm} loading={loading} autoFocus={tone !== "danger"}>
        {confirmLabel}
      </Button>
    </div>
  );
}
