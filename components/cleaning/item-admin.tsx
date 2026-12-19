"use client";

import { Check, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { cleaningItemSchema, DEPARTMENT_KEYS, DEPARTMENTS, FREQUENCIES, FREQUENCY_KEYS, type Area, type DepartmentKey, type FrequencyKey } from "@/lib/cleaning";
import { saveCleaningItem, setCleaningItemActive } from "@/lib/cleaning-actions";
import { cn } from "@/lib/utils";
import { ui } from "@/components/entries/entry-steps";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { SegmentedControl } from "@/components/ui/segmented";
import { DepartmentIcon } from "./department-icon";

export type AdminItem = { id: string; department: DepartmentKey; areaKey: string; name: string; frequency: FrequencyKey; active: boolean };

/** Lista de limpieza: departamentos y áreas fijos; dentro de cada área se agregan, editan o quitan actividades. */
export function ItemAdmin({ items }: { items: AdminItem[] }) {
  const router = useRouter();
  const [department, setDepartment] = useState<DepartmentKey>("VENTA_GENERAL");
  const [editing, setEditing] = useState<{ area: Area; item?: AdminItem; key: number } | null>(null);
  const [removing, setRemoving] = useState<AdminItem | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const setActive = async (item: AdminItem, active: boolean) => {
    setBusy(item.id);
    try {
      const res = await setCleaningItemActive({ id: item.id, active });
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

  const archived = items.filter((i) => i.department === department && !i.active);

  return (
    <>
      <SegmentedControl
        size="lg"
        fullWidth
        aria-label="Departamento"
        className="mb-5 max-sm:[&_button]:flex-auto max-sm:[&_button]:px-1 max-sm:[&_button]:text-[14px]"
        value={department}
        onChange={setDepartment}
        options={DEPARTMENT_KEYS.map((k) => ({ value: k, label: DEPARTMENTS[k].label, icon: <DepartmentIcon department={k} className="max-sm:hidden" /> }))}
      />

      <div className="grid gap-4">
        {DEPARTMENTS[department].areas.map((area) => {
          const rows = items.filter((i) => i.active && i.department === department && i.areaKey === area.key);
          return (
            <Card key={area.key} className="overflow-hidden">
              <div className="flex items-center gap-3 border-b border-line bg-canvas/60 py-2 pr-2 pl-4 sm:pr-3 sm:pl-5">
                <h2 className="min-w-0 flex-1 text-[17px]">{area.name}</h2>
                <Button variant="ghost" className="text-brand-700" onClick={() => setEditing({ area, key: Date.now() })} aria-label={`Agregar actividad en ${area.name}`}>
                  <Plus /> Agregar
                </Button>
              </div>
              {rows.length === 0 ? (
                <p className="px-4 py-5 text-[15px] text-ink-3 sm:px-5">Sin actividades: esta área no aparece en el checklist.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {rows.map((i) => (
                    <li key={i.id} className="flex min-h-14 items-center gap-2 py-1.5 pr-2 pl-4 sm:pr-3 sm:pl-5">
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="min-w-0 text-[17px] leading-tight">{i.name}</span>
                        <Badge tone={i.frequency === "DIARIO" ? "green" : "blue"}>{FREQUENCIES[i.frequency].label}</Badge>
                      </div>
                      <Button size="icon" variant="ghost" aria-label={`Editar ${i.name}`} onClick={() => setEditing({ area, item: i, key: Date.now() })}>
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
          );
        })}

        {archived.length > 0 && (
          <section className="mt-4">
            <h2 className="mb-3 text-lg">Fuera de la lista</h2>
            <Card className="overflow-hidden">
              <ul className="divide-y divide-line">
                {archived.map((i) => (
                  <li key={i.id} className="flex min-h-16 items-center gap-3 py-2 pr-3 pl-4 sm:pl-5">
                    <div className="min-w-0 flex-1">
                      <div className="leading-tight text-ink-2">{i.name}</div>
                      <div className="text-[13px] text-ink-3">
                        {DEPARTMENTS[department].areas.find((a) => a.key === i.areaKey)?.name} · {FREQUENCIES[i.frequency].label}
                      </div>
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
      </div>

      {editing && (
        <ItemDialog
          key={editing.key}
          department={department}
          area={editing.area}
          item={editing.item}
          onClose={() => setEditing(null)}
          onSaved={() => {
            toast.success(editing.item ? "Cambios guardados" : "Agregada al checklist");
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
        description="Ya no saldrá en los checklists nuevos. Los registros pasados no cambian y puedes volver a ponerla cuando quieras."
        confirmLabel="Quitar"
      />
    </>
  );
}

function ItemDialog({ department, area, item, onClose, onSaved }: { department: DepartmentKey; area: Area; item?: AdminItem; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(item?.name ?? "");
  const [frequency, setFrequency] = useState<FrequencyKey>(item?.frequency ?? "DIARIO");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const parsed = cleaningItemSchema.safeParse({ department, areaKey: area.key, name, frequency });
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    setSaving(true);
    setError(null);
    try {
      const res = await saveCleaningItem({ id: item?.id, fields: parsed.data });
      if (!res.ok) return setError(res.error);
      onSaved();
    } catch {
      setError("No se pudo conectar. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={onClose} dismissible={!saving} title={item ? "Editar actividad" : "Agregar actividad"} description={`${DEPARTMENTS[department].label} · ${area.name}`}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="grid grid-cols-1 gap-5"
      >
        <Field label="¿Qué se limpia?" htmlFor="item-name" error={error}>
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
            placeholder="Ej. Tarja lavado de manos"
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
