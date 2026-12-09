"use client";

import { KeyRound, UserCheck, UserX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { resetPassword, setUserActive, updateUser } from "@/lib/users-actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { SegmentedControl } from "@/components/ui/segmented";
import { PasswordInput } from "./password-input";

type U = { id: string; name: string; jobTitle: string; role: "admin" | "employee"; active: boolean };
type Busy = null | "save" | "password" | "activate" | "deactivate";

export function AccountPanel({ user, isSelf }: { user: U; isSelf: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<Busy>(null);
  const [pwOpen, setPwOpen] = useState(false);
  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [role, setRole] = useState<U["role"]>(user.role);

  async function onSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy("save");
    const res = await updateUser({
      userId: user.id,
      name: String(f.get("name")),
      jobTitle: String(f.get("jobTitle")),
      role: f.get("role") as U["role"],
    });
    setBusy(null);
    if (!res.ok) return toast.error(res.error);
    toast.success("Datos actualizados");
    router.refresh();
  }

  async function onPassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy("password");
    const res = await resetPassword({ userId: user.id, password: String(f.get("password")) });
    setBusy(null);
    if (!res.ok) return toast.error(res.error);
    toast.success(isSelf ? "Contraseña actualizada" : "Contraseña actualizada. Se cerraron sus sesiones abiertas.");
    setPwOpen(false);
  }

  async function onToggleActive(active: boolean) {
    setBusy(active ? "activate" : "deactivate");
    const res = await setUserActive({ userId: user.id, active });
    setBusy(null);
    setDeactivateOpen(false);
    if (!res.ok) return toast.error(res.error);
    toast.success(active ? "Cuenta reactivada" : "Cuenta desactivada");
    router.refresh();
  }

  return (
    <aside className="grid gap-4">
      <Card className="p-5">
        <h3 className="mb-4">Datos de la cuenta</h3>
        <form onSubmit={onSave} className="grid gap-4">
          <Field label="Nombre" htmlFor="name">
            <Input id="name" name="name" defaultValue={user.name} required />
          </Field>
          <Field label="Puesto" htmlFor="jobTitle">
            <Input id="jobTitle" name="jobTitle" defaultValue={user.jobTitle} />
          </Field>
          <Field label="Rol" hint={isSelf ? "No puedes cambiar tu propio rol." : undefined}>
            <SegmentedControl
              aria-label="Rol"
              name="role"
              fullWidth
              disabled={isSelf}
              value={role}
              onChange={setRole}
              options={[
                { value: "employee", label: "Empleado" },
                { value: "admin", label: "Admin" },
              ]}
            />
          </Field>
          <Button type="submit" variant="secondary" loading={busy === "save"} disabled={busy !== null && busy !== "save"}>
            {busy === "save" ? "Guardando…" : "Guardar datos"}
          </Button>
        </form>
      </Card>

      <Card className="grid gap-2 p-5">
        <h3 className="mb-2">Acceso</h3>
        <Button variant="secondary" onClick={() => setPwOpen(true)}>
          <KeyRound /> Cambiar contraseña
        </Button>
        {!isSelf &&
          (user.active ? (
            <Button variant="danger-ghost" onClick={() => setDeactivateOpen(true)}>
              <UserX /> Desactivar cuenta
            </Button>
          ) : (
            <Button variant="brand" onClick={() => onToggleActive(true)} loading={busy === "activate"}>
              <UserCheck /> {busy === "activate" ? "Reactivando…" : "Reactivar cuenta"}
            </Button>
          ))}
      </Card>

      <Dialog
        open={pwOpen}
        onClose={() => setPwOpen(false)}
        dismissible={busy !== "password"}
        title="Cambiar contraseña"
        description={isSelf ? undefined : "Se cerrarán sus sesiones abiertas."}
      >
        <form onSubmit={onPassword} className="grid gap-4">
          <Field label="Nueva contraseña" htmlFor="new-password" hint="Mínimo 8 caracteres">
            <PasswordInput id="new-password" name="password" />
          </Field>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setPwOpen(false)} disabled={busy === "password"}>
              Cancelar
            </Button>
            <Button type="submit" loading={busy === "password"}>
              {busy === "password" ? "Guardando…" : "Guardar contraseña"}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={deactivateOpen}
        onClose={() => setDeactivateOpen(false)}
        onConfirm={() => onToggleActive(false)}
        loading={busy === "deactivate"}
        tone="danger"
        title={`¿Desactivar a ${user.name}?`}
        description="No podrá entrar al portal. Sus registros y documentos se conservan, y puedes reactivar la cuenta cuando quieras."
        confirmLabel="Desactivar cuenta"
      />
    </aside>
  );
}
