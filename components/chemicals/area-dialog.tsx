"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { areaNameSchema } from "@/lib/chemicals";
import { saveArea, type SavedItem } from "@/lib/chemicals-actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";

/** Alta o cambio de nombre de un área de uso. El padre lo monta con `key` para empezar limpio. */
export function AreaDialog({
  open,
  onClose,
  moduleId,
  area,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  moduleId: string;
  area?: SavedItem;
  onSaved: (area: SavedItem) => void;
}) {
  const [name, setName] = useState(area?.name ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const parsed = areaNameSchema.safeParse(name);
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    setSaving(true);
    setError(null);
    try {
      const res = await saveArea({ moduleId, id: area?.id, name: parsed.data });
      if (!res.ok) return setError(res.error);
      onSaved(res.data!);
    } catch {
      setError("No se pudo conectar. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} dismissible={!saving} title={area ? "Cambiar nombre" : "Agregar área"}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="grid grid-cols-1 gap-5"
      >
        <Field label="Nombre del área" htmlFor="area-name" error={error}>
          <Input
            id="area-name"
            data-autofocus
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            autoCapitalize="sentences"
            autoComplete="off"
            enterKeyHint="done"
            maxLength={80}
            placeholder="Ej. Cámaras frías"
            aria-invalid={!!error || undefined}
          />
        </Field>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" size="lg" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" variant="brand" size="lg" loading={saving}>
            <Plus /> {area ? "Guardar" : "Agregar"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
