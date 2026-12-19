"use client";

import { UserPlus } from "lucide-react";
import { useState } from "react";
import { addWorker, renameWorker, type WorkerData } from "@/lib/hygiene-actions";
import { workerNameSchema } from "@/lib/hygiene";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";

/**
 * Alta (o cambio de nombre) de un trabajador: un solo campo, pensado para hacerse
 * al momento desde la revisión. El padre lo monta con `key` para empezar limpio.
 */
export function WorkerNameDialog({
  open,
  onClose,
  moduleId,
  worker,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  moduleId: string;
  /** Si se da, se renombra a este trabajador; si no, se agrega uno nuevo. */
  worker?: WorkerData;
  onSaved: (worker: WorkerData) => void;
}) {
  const [name, setName] = useState(worker?.name ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const parsed = workerNameSchema.safeParse(name);
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    setSaving(true);
    setError(null);
    try {
      const res = worker
        ? await renameWorker({ moduleId, id: worker.id, name: parsed.data })
        : await addWorker({ moduleId, name: parsed.data });
      if (!res.ok) return setError(res.error);
      onSaved(worker ? { id: worker.id, name: parsed.data } : res.data!);
    } catch {
      setError("No se pudo conectar. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      dismissible={!saving}
      title={worker ? "Cambiar nombre" : "Agregar trabajador"}
      description={worker ? undefined : "Aparecerá en Buenas prácticas, Despacho de químicos y Limpieza."}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="grid gap-5"
      >
        <Field label="Nombre completo" htmlFor="worker-name" error={error}>
          <Input
            id="worker-name"
            data-autofocus
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            autoCapitalize="words"
            autoComplete="off"
            enterKeyHint="done"
            maxLength={80}
            placeholder="Ej. Juan Pérez López"
            aria-invalid={!!error || undefined}
          />
        </Field>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" size="lg" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" variant="brand" size="lg" loading={saving}>
            <UserPlus /> {worker ? "Guardar" : "Agregar"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
