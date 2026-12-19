"use client";

import { Apple, ClipboardList, Home, LayoutGrid, Menu, ScrollText, Truck, Users } from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { CatalogPermissions } from "@/lib/module-access";
import { cn } from "@/lib/utils";
import { Spinner } from "@/components/ui/spinner";
import { RAIL } from "./rail";


/** Respuesta inmediata al clic: el destino se marca y aparece un indicador si la carga tarda. */
function PendingHint() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden
      className={cn(
        "ml-auto grid size-5 shrink-0 place-items-center text-ink-3 transition-opacity duration-150",
        RAIL.hide,
        // Retraso de 120 ms: si la navegación es instantánea, no parpadea.
        pending ? "opacity-100 delay-[120ms]" : "opacity-0",
      )}
    >
      {pending && <Spinner className="size-4" />}
    </span>
  );
}

const itemClass = (active: boolean) =>
  cn(
    // 44 px mínimo: se toca con el dedo en iPad.
    "pressable flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] leading-snug [&>svg]:size-5 [&>svg]:shrink-0",
    RAIL.center,
    active
      ? "bg-surface font-medium text-ink shadow-[var(--shadow-card)] ring-1 ring-line/60 [&>svg]:text-brand-600"
      : "text-ink-2 hover:bg-ink/[0.05] hover:text-ink active:bg-ink/[0.08] [&>svg]:text-ink-3",
  );

function NavLink({ href, active, icon, label, children }: { href: string; active: boolean; icon: ReactNode; label: string; children?: ReactNode }) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined} title={label} className={itemClass(active)}>
      {icon}
      <span className={cn("min-w-0 flex-1 truncate whitespace-nowrap", RAIL.hide)}>{children ?? label}</span>
      <PendingHint />
    </Link>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <>
      <div className={cn("mt-5 mb-1.5 px-3 text-[13px] font-semibold tracking-[0.04em] text-ink-3 uppercase", RAIL.hide)}>{children}</div>
      {/* Contraída: un separador en lugar del título. */}
      <div aria-hidden className="mx-3 my-3 hidden border-t border-line lg:group-data-[collapsed]/shell:block" />
    </>
  );
}

export function SidebarNav({
  formPrefixes,
  isAdmin,
  canManageProducts,
  canManageSuppliers,
}: { formPrefixes: string[]; isAdmin: boolean } & CatalogPermissions) {
  const pathname = usePathname();
  const inForm = pathname.startsWith("/formularios") || formPrefixes.some((p) => pathname.startsWith(p));
  const inModules = !inForm && (pathname.startsWith("/modulos") || pathname.startsWith("/m/"));

  return (
    <nav className="chrome flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-3 pb-4" aria-label="Principal">
      <ul className="grid gap-0.5">
        <li>
          <NavLink href="/" active={pathname === "/"} icon={<Home />} label="Inicio" />
        </li>
        <li>
          <NavLink href="/formularios" active={inForm} icon={<ClipboardList />} label="Formularios" />
        </li>
        <li>
          <NavLink href="/modulos" active={inModules} icon={<LayoutGrid />} label="Módulos" />
        </li>
      </ul>

      {(isAdmin || canManageProducts || canManageSuppliers) && (
        <>
          <SectionLabel>{isAdmin ? "Administración" : "Catálogos"}</SectionLabel>
          <ul className="grid gap-0.5">
            {isAdmin && (
              <li>
                <NavLink href="/admin/usuarios" active={pathname.startsWith("/admin/usuarios")} icon={<Users />} label="Usuarios y permisos" />
              </li>
            )}
            {canManageProducts && (
              <li>
                <NavLink href="/admin/productos" active={pathname.startsWith("/admin/productos")} icon={<Apple />} label="Productos" />
              </li>
            )}
            {canManageSuppliers && (
              <li>
                <NavLink href="/admin/proveedores" active={pathname.startsWith("/admin/proveedores")} icon={<Truck />} label="Proveedores" />
              </li>
            )}
            {isAdmin && (
              <li>
                <NavLink href="/admin/auditoria" active={pathname.startsWith("/admin/auditoria")} icon={<ScrollText />} label="Bitácora de cambios" />
              </li>
            )}
          </ul>
        </>
      )}
    </nav>
  );
}

type DrawerState = "closed" | "open" | "closing";

/**
 * iPad vertical / teléfono: barra superior de 56 px con menú, marca y un botón grande de Inicio.
 * La navegación principal es la cuadrícula de módulos en Inicio; el cajón da la lista completa.
 */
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
      <header className="material chrome sticky top-0 z-30 border-b border-line/60 pt-[env(safe-area-inset-top)]">
        <div className="flex h-14 items-center gap-2 px-3 sm:h-16 sm:px-6">
          <button
            ref={triggerRef}
            type="button"
            onClick={() => setState("open")}
            aria-label="Abrir menú"
            aria-expanded={state === "open"}
            className="pressable grid size-11 place-items-center rounded-xl text-ink-2 hover:bg-ink/[0.05] active:bg-ink/10"
          >
            <Menu className="size-6" />
          </button>
          <div className="min-w-0 flex-1">{brand}</div>
          {pathname !== "/" && (
            <Link
              href="/"
              className="pressable inline-flex h-11 items-center gap-2 rounded-xl px-3.5 text-base font-medium text-brand-700 hover:bg-brand-50 active:bg-brand-100"
            >
              <Home className="size-5" /> Inicio
            </Link>
          )}
        </div>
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
            className="drawer-panel absolute inset-y-0 left-0 flex w-[min(22rem,85vw)] flex-col bg-[hsl(240_6%_95%)] pt-[calc(1rem+env(safe-area-inset-top))] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] shadow-[var(--shadow-pop)] outline-none"
          >
            {children}
          </div>
        </div>
      )}
    </div>
  );
}
