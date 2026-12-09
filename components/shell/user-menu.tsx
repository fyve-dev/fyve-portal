"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { ConfirmDialog } from "@/components/ui/dialog";

export function UserMenu({ user }: { user: { name: string; username: string; isAdmin: boolean } }) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const initials = user.name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

  async function signOut() {
    setPending(true);
    const { error } = await authClient.signOut();
    if (error) {
      setPending(false);
      toast.error("No se pudo cerrar la sesión. Intenta de nuevo.");
      return;
    }
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="chrome flex items-center gap-3 border-t border-line px-4 py-3 lg:group-data-[collapsed]/shell:flex-col lg:group-data-[collapsed]/shell:gap-1.5 lg:group-data-[collapsed]/shell:px-0">
      <div title={user.name} className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-sm font-semibold text-white">
        {initials}
      </div>
      <div className="min-w-0 flex-1 leading-tight lg:group-data-[collapsed]/shell:hidden">
        <div className="truncate text-[15px] font-medium">{user.name}</div>
        <div className="truncate text-[13px] text-ink-3">
          @{user.username} · {user.isAdmin ? "Administrador" : "Empleado"}
        </div>
      </div>
      <button
        type="button"
        aria-label="Cerrar sesión"
        title="Cerrar sesión"
        onClick={() => setConfirmOpen(true)}
        className="pressable grid size-11 place-items-center rounded-xl text-ink-3 hover:bg-ink/[0.06] hover:text-ink active:bg-ink/10"
      >
        <LogOut className="size-5" />
      </button>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={signOut}
        loading={pending}
        title="¿Cerrar sesión?"
        description="Tendrás que ingresar tu usuario y contraseña para volver a entrar."
        confirmLabel="Cerrar sesión"
      />
    </div>
  );
}
