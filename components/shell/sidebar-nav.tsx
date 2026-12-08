"use client";

import { Home, Menu, ScrollText, Users } from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Spinner } from "@/components/ui/spinner";

export type NavModule = { slug: string; number: string; name: string };

/** Respuesta inmediata al clic: el destino se marca y aparece un indicador si la carga tarda. */
function PendingHint() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden
      className={cn(
        "ml-auto grid size-4 shrink-0 place-items-center text-ink-3 transition-opacity duration-150",
        // Retraso de 120 ms: si la navegación es instantánea, no parpadea.
        pending ? "opacity-100 delay-[120ms]" : "opacity-0",
      )}
    >
      {pending && <Spinner className="size-3.5" />}
    </span>
  );
}

function NavLink({ href, active, children }: { href: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "pressable flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13.5px] leading-snug",
        active
          ? "bg-surface font-medium text-ink shadow-[var(--shadow-card)] ring-1 ring-line/60"
          : "text-ink-2 hover:bg-ink/[0.05] hover:text-ink active:bg-ink/[0.08]",
      )}
    >
      {children}
      <PendingHint />
    </Link>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return <div className="mt-5 mb-1.5 px-2.5 text-[11px] font-semibold tracking-[0.04em] text-ink-3 uppercase">{children}</div>;
}

export function SidebarNav({ modules, isAdmin }: { modules: NavModule[]; isAdmin: boolean }) {
  const pathname = usePathname();
  return (
    <nav className="flex-1 overflow-y-auto overscroll-contain px-3 pb-4" aria-label="Principal">
      <NavLink href="/" active={pathname === "/"}>
        <Home className="size-4 shrink-0 text-ink-3" /> Inicio
      </NavLink>

      <SectionLabel>Módulos</SectionLabel>
      {modules.length === 0 && <p className="px-2.5 text-[13px] text-ink-3">Aún no tienes módulos asignados.</p>}
      <ul className="grid gap-0.5">
        {modules.map((m) => (
          <li key={m.slug}>
            <NavLink href={`/m/${m.slug}`} active={pathname.startsWith(`/m/${m.slug}`)}>
              <span className="w-5 shrink-0 font-mono text-[11.5px] text-ink-3 tabular-nums">{m.number}</span>
              <span className="min-w-0">{m.name}</span>
            </NavLink>
          </li>
        ))}
      </ul>

      {isAdmin && (
        <>
          <SectionLabel>Administración</SectionLabel>
          <ul className="grid gap-0.5">
            <li>
              <NavLink href="/admin/usuarios" active={pathname.startsWith("/admin/usuarios")}>
                <Users className="size-4 shrink-0 text-ink-3" /> Usuarios y permisos
              </NavLink>
            </li>
            <li>
              <NavLink href="/admin/auditoria" active={pathname.startsWith("/admin/auditoria")}>
                <ScrollText className="size-4 shrink-0 text-ink-3" /> Bitácora de cambios
              </NavLink>
            </li>
          </ul>
        </>
      )}
    </nav>
  );
}

type DrawerState = "closed" | "open" | "closing";

export function MobileNav({ brand, children }: { brand: ReactNode; children: ReactNode }) {
  const [state, setState] = useState<DrawerState>("closed");
  const pathname = usePathname();
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const close = () => setState((s) => (s === "open" ? "closing" : s));

  // Cierra el menú al navegar.
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    if (state === "open") setState("closing");
  }

  useEffect(() => {
    if (state === "closed") return;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    if (state === "open") panelRef.current?.focus();
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [state]);

  useEffect(() => {
    if (state !== "closing") return;
    // Sale por donde entró; al terminar se desmonta y el foco vuelve al botón.
    const panel = panelRef.current;
    const done = (e?: Event) => {
      if (e && e.target !== panel) return;
      setState("closed");
      triggerRef.current?.focus();
    };
    panel?.addEventListener("animationend", done);
    const fallback = window.setTimeout(() => done(), 280);
    return () => {
      panel?.removeEventListener("animationend", done);
      window.clearTimeout(fallback);
    };
  }, [state]);

  return (
    <div className="no-print lg:hidden">
      <header className="material sticky top-0 z-30 flex items-center justify-between border-b border-line/60 pr-3">
        {brand}
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setState("open")}
          aria-label="Abrir menú"
          aria-expanded={state === "open"}
          className="pressable grid size-10 place-items-center rounded-lg text-ink-2 hover:bg-ink/[0.05] active:bg-ink/10"
        >
          <Menu className="size-5" />
        </button>
      </header>
      {state !== "closed" && (
        <div className="fixed inset-0 z-40" data-closing={state === "closing" ? "" : undefined}>
          <div className="drawer-scrim absolute inset-0 bg-black/30" onClick={close} />
          <div
            ref={panelRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Menú"
            className="drawer-panel absolute inset-y-0 left-0 flex w-[min(20rem,85vw)] flex-col bg-[hsl(240_6%_95%)] pt-4 shadow-[var(--shadow-pop)] outline-none"
          >
            {children}
          </div>
        </div>
      )}
    </div>
  );
}
