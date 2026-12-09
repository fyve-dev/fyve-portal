"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { createUser } from "@/lib/users-actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { SegmentedControl } from "@/components/ui/segmented";
import { PasswordInput } from "./password-input";

export function NewUserButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [role, setRole] = useState<"employee" | "admin">("employee");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setPending(true);
    setError(null);
    const res = await createUser({
      name: String(f.get("name")),
      username: String(f.get("username")),
      password: String(f.get("password")),
      jobTitle: String(f.get("jobTitle")),
      role: f.get("role") as "admin" | "employee",
    });
    setPending(false);
    if (!res.ok) return setError(res.error);
    toast.success("Usuario creado. Ahora asigna sus módulos.");
    setOpen(false);
    router.push(`/admin/usuarios/${res.data!.id}`);
  }

  return (
    <>
      <Button
        onClick={() => {
          setRole("employee");
          setError(null);
          setOpen(true);
        }}
      >
        <Plus /> Nuevo usuario
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        dismissible={!pending}
        title="Nuevo usuario"
        description="Comparte el usuario y la contraseña con la persona. Podrás cambiarla después."
      >
        <form onSubmit={onSubmit} className="grid gap-4">
          <Field label="Nombre completo" htmlFor="name">
            <Input id="name" name="name" required autoComplete="off" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Usuario" htmlFor="username" hint="Ej. jperez">
              <Input id="username" name="username" required autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" />
            </Field>
            <Field label="Puesto" htmlFor="jobTitle" hint="Opcional">
              <Input id="jobTitle" name="jobTitle" placeholder="Inspector de calidad" />
            </Field>
          </div>
          <Field label="Contraseña inicial" htmlFor="password" hint="Mínimo 8 caracteres">
            <PasswordInput id="password" name="password" />
          </Field>
          <Field
            label="Rol"
            hint={role === "employee" ? "Ve solo los módulos que le asignes." : "Ve todo y gestiona usuarios."}
          >
            <SegmentedControl
              aria-label="Rol"
              name="role"
              fullWidth
              value={role}
              onChange={setRole}
              options={[
                { value: "employee", label: "Empleado" },
                { value: "admin", label: "Administrador" },
              ]}
            />
          </Field>
          {error && <p role="alert" className="appear rounded-xl bg-red-50 px-4 py-3 text-[15px] text-red-700">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={pending}>
              {pending ? "Creando…" : "Crear usuario"}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
