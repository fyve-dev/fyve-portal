"use client";

import { Check, Pencil, Plus, RotateCcw, Trash2, Wrench } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { equipmentItemSchema } from "@/lib/equipment";
import { saveEquipmentItem, setEquipmentItemActive } from "@/lib/equipment-actions";
import { FREQUENCIES, FREQUENCY_KEYS, type FrequencyKey } from "@/lib/frequency";
import { cn } from "@/lib/utils";
import { ui } from "@/components/entries/entry-steps";
import { Button } from "@/components/ui/button";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";

export type AdminItem = { id: string; name: string; frequency: FrequencyKey; active: boolean };

/** Lista de equipos a inspeccionar: agregar, editar, quitar y volver a poner. */
export function EquipmentItemAdmin({ items }: { items: AdminItem[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<{ item?: AdminItem; key: number } | null>(null);
  const [removing, setRemoving] = useState<AdminItem | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const setActive = async (item: AdminItem, active: boolean) => {
    setBusy(item.id);
    try {
      const res = await setEquipmentItemActive({ id: item.id, active });
      if (!res.ok) return void toast.error(res.error);
      toast.success(active ? `${item.name}: de nuevo en la lista` : `${item.name}: fuera de la lista`);
      setRemoving(null);
      router.refresh();
    } catch {
      toast.error("No se pudo conectar. Intenta de nuevo.");
    } finally {
      setBusy(null);
    }
  };

  const active = items.filter((i) => i.active);
  const archived = items.filter((i) => !i.active);

  return (
    <>
      <div className="mb-3 flex items-center gap-3">
        <h2 className="min-w-0 flex-1 text-lg tabular-nums">
          En la lista <span className="font-normal text-ink-3">· {active.length}</span>
        </h2>
        <Button variant="brand" size="lg" onClick={() => setEditing({ key: Date.now() })}>
          <Plus /> Agregar equipo
        </Button>
      </div>
      <Card className="overflow-hidden">
        {active.length === 0 ? (
          <EmptyState icon={<Wrench />} title="Sin equipos">
            Agrega el primero para poder llenar la inspección.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {active.map((i) => (
              <li key={i.id} className="flex min-h-14 items-center gap-2 py-1.5 pr-2 pl-4 sm:pr-3 sm:pl-5">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="min-w-0 text-[17px] leading-tight break-words">{i.name}</span>
                  <Badge tone={i.frequency === "DIARIO" ? "green" : "blue"}>{FREQUENCIES[i.frequency].label}</Badge>
                </div>
                <Button size="icon" variant="ghost" aria-label={`Editar ${i.name}`} onClick={() => setEditing({ item: i, key: Date.now() })}>
                  <Pencil />
                </Button>
                <Button size="icon" variant="danger-ghost" aria-label={`Quitar ${i.name}`} onClick={() => setRemoving(i)}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {archived.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg">Fuera de la lista</h2>
          <Card className="overflow-hidden">
            <ul className="divide-y divide-line">
              {archived.map((i) => (
                <li key={i.id} className="flex min-h-16 flex-wrap items-center gap-x-3 gap-y-2 py-2 pr-3 pl-4 sm:pl-5">
                  <div className="min-w-[min(100%,10rem)] flex-1">
                    <div className="leading-tight break-words text-ink-2">{i.name}</div>
                    <div className="text-[13px] text-ink-3">{FREQUENCIES[i.frequency].label}</div>
                  </div>
                  <Button variant="secondary" loading={busy === i.id} onClick={() => setActive(i, true)}>
                    <RotateCcw /> Volver a poner
                  </Button>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}

      {editing && (
        <ItemDialog
          key={editing.key}
          item={editing.item}
          onClose={() => setEditing(null)}
          onSaved={() => {
            toast.success(editing.item ? "Cambios guardados" : "Agregado a la inspección");
            setEditing(null);
            router.refresh();
          }}
        />
      )}
      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && setActive(removing, false)}
        loading={!!removing && busy === removing.id}
        tone="danger"
        title={`¿Quitar «${removing?.name ?? ""}»?`}
        description="Ya no saldrá en las inspecciones nuevas. Los registros pasados no cambian y puedes volver a ponerlo cuando quieras."
        confirmLabel="Quitar"
      />
    </>
  );
}

function ItemDialog({ item, onClose, onSaved }: { item?: AdminItem; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(item?.name ?? "");
  const [frequency, setFrequency] = useState<FrequencyKey>(item?.frequency ?? "DIARIO");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const parsed = equipmentItemSchema.safeParse({ name, frequency });
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    setSaving(true);
    setError(null);
    try {
      const res = await saveEquipmentItem({ id: item?.id, fields: parsed.data });
      if (!res.ok) return setError(res.error);
      onSaved();
    } catch {
      setError("No se pudo conectar. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={onClose} dismissible={!saving} title={item ? "Editar equipo" : "Agregar equipo"}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="grid grid-cols-1 gap-5"
      >
        <Field label="¿Qué se revisa?" htmlFor="item-name" error={error}>
          <Input
            id="item-name"
            data-autofocus
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            autoCapitalize="sentences"
            autoComplete="off"
            enterKeyHint="done"
            maxLength={100}
            placeholder="Ej. Refrigerador vertical 4 (sótano)"
            aria-invalid={!!error || undefined}
          />
        </Field>
        <div>
          <span className={ui.label}>¿Cada cuánto?</span>
          <div role="radiogroup" aria-label="Frecuencia" className="grid grid-cols-2 gap-2.5">
            {FREQUENCY_KEYS.map((k) => {
              const on = frequency === k;
              return (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setFrequency(k)}
                  className={cn("pressable flex min-h-14 items-center justify-between gap-2 rounded-2xl px-4 text-left text-[17px] font-semibold", on ? ui.selected : ui.raised)}
                >
                  {FREQUENCIES[k].label}
                  {on && <Check className="size-5 shrink-0 text-brand-600" strokeWidth={3} />}
                </button>
              );
            })}
          </div>
          <p className="mt-2 px-1 text-[15px] text-ink-3">{FREQUENCIES[frequency].hint}.</p>
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" size="lg" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" variant="brand" size="lg" loading={saving}>
            {item ? <Check /> : <Plus />} {item ? "Guardar" : "Agregar"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
