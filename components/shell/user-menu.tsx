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
    <div className="flex items-center gap-2.5 border-t border-line px-4 py-3">
      <div className="grid size-8 shrink-0 place-items-center rounded-full bg-ink text-xs font-semibold text-white">
        {initials}
      </div>
      <div className="min-w-0 flex-1 leading-tight">
        <div className="truncate text-[13.5px] font-medium">{user.name}</div>
        <div className="truncate text-xs text-ink-3">
          @{user.username} · {user.isAdmin ? "Administrador" : "Empleado"}
        </div>
      </div>
      <button
        type="button"
        aria-label="Cerrar sesión"
        title="Cerrar sesión"
        onClick={() => setConfirmOpen(true)}
        className="pressable grid size-8 place-items-center rounded-lg text-ink-3 hover:bg-ink/[0.06] hover:text-ink active:bg-ink/10"
      >
        <LogOut className="size-4" />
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
