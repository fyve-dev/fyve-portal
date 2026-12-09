"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { createContext, useContext, useState, type ReactNode } from "react";
import { SIDEBAR_COOKIE } from "./rail";

type Shell = { collapsed: boolean; setCollapsed: (v: boolean) => void };
const ShellContext = createContext<Shell>({ collapsed: false, setCollapsed: () => {} });
export const useShell = () => useContext(ShellContext);

export function ShellFrame({ initialCollapsed, children }: { initialCollapsed: boolean; children: ReactNode }) {
  const [collapsed, setState] = useState(initialCollapsed);
  const setCollapsed = (v: boolean) => {
    setState(v);
    // Cookie (no localStorage) para que el servidor pinte el ancho correcto desde el primer cuadro.
    document.cookie = `${SIDEBAR_COOKIE}=${v ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
  };
  return (
    <ShellContext.Provider value={{ collapsed, setCollapsed }}>
      <div
        data-collapsed={collapsed || undefined}
        className="group/shell min-h-dvh pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:transition-[grid-template-columns] lg:duration-200 lg:ease-out motion-reduce:transition-none lg:data-[collapsed]:grid-cols-[4.75rem_minmax(0,1fr)]"
      >
        {children}
      </div>
    </ShellContext.Provider>
  );
}

export function SidebarToggle() {
  const { collapsed, setCollapsed } = useShell();
  const label = collapsed ? "Mostrar barra lateral" : "Contraer barra lateral";
  return (
    <button
      type="button"
      onClick={() => setCollapsed(!collapsed)}
      aria-label={label}
      aria-expanded={!collapsed}
      title={label}
      className="pressable chrome grid size-11 shrink-0 place-items-center rounded-xl text-ink-3 hover:bg-ink/[0.05] hover:text-ink active:bg-ink/10"
    >
      {collapsed ? <PanelLeftOpen className="size-5" /> : <PanelLeftClose className="size-5" />}
    </button>
  );
}
