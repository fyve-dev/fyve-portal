"use client";

import { FlaskConical, MapPin, Pencil, Plus, RotateCcw, Archive, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDeferredValue, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { MEASURES } from "@/lib/chemicals";
import { setAreaActive, setChemicalActive } from "@/lib/chemicals-actions";
import { cn, normalize } from "@/lib/utils";
import { WorkerAdmin, type WorkerRow } from "@/components/hygiene/worker-admin";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { SearchBar } from "@/components/ui/search-bar";
import { SegmentedControl } from "@/components/ui/segmented";
import { AreaDialog } from "./area-dialog";
import { ChemicalDialog, type EditableChemical } from "./chemical-dialog";

export type ChemicalRow = EditableChemical & { active: boolean };
export type AreaRow = { id: string; name: string; active: boolean; movements: number };
type Tab = "chemicals" | "areas" | "workers";

const count = (n: number) => (n === 0 ? "Sin movimientos" : `${n} ${n === 1 ? "movimiento" : "movimientos"}`);

export function CatalogAdmin({
  moduleId,
  chemicals,
  areas,
  workers,
}: {
  moduleId: string;
  chemicals: ChemicalRow[];
  areas: AreaRow[];
  workers: WorkerRow[];
}) {
  const [tab, setTab] = useState<Tab>("chemicals");
  return (
    <>
      <SegmentedControl
        aria-label="Catálogo"
        size="lg"
        fullWidth
        className="mb-4 max-sm:[&_button]:flex-auto max-sm:[&_button]:px-2"
        value={tab}
        onChange={setTab}
        options={[
          { value: "chemicals", label: "Químicos", icon: <FlaskConical className="max-sm:hidden" /> },
          { value: "areas", label: "Áreas", icon: <MapPin className="max-sm:hidden" /> },
          { value: "workers", label: "Trabajadores", icon: <Users className="max-sm:hidden" /> },
        ]}
      />
      {tab === "chemicals" && (
        <CatalogList
          key="chemicals"
          moduleId={moduleId}
          rows={chemicals}
          icon={<FlaskConical />}
          noun="químico"
          addLabel="Agregar químico"
          emptyHint="Agrega los químicos de limpieza que se usan en planta."
          searchText={(c) => `${c.name} ${c.brand ?? ""} ${c.intendedUse ?? ""}`}
          detail={(c) => (
            <>
              {[c.brand, MEASURES[c.measure].label, count(c.movements)].filter(Boolean).join(" · ")}
              {c.intendedUse && <span className="block">{c.intendedUse}</span>}
            </>
          )}
          toggle={setChemicalActive}
          renderDialog={(item, close, saved) => <ChemicalDialog open onClose={close} moduleId={moduleId} chemical={item} onSaved={saved} />}
        />
      )}
      {tab === "areas" && (
        <CatalogList
          key="areas"
          moduleId={moduleId}
          rows={areas}
          icon={<MapPin />}
          noun="área"
          addLabel="Agregar área"
          emptyHint="Agrega las áreas donde se usan los químicos: cámaras, baños, pisos…"
          searchText={(a) => a.name}
          detail={(a) => count(a.movements)}
          toggle={setAreaActive}
          renderDialog={(item, close, saved) => <AreaDialog open onClose={close} moduleId={moduleId} area={item} onSaved={saved} />}
        />
      )}
      {tab === "workers" && <WorkerAdmin moduleId={moduleId} rows={workers} />}
    </>
  );
}

/** Lista administrable con búsqueda, activos / de baja, alta y edición. */
function CatalogList<T extends { id: string; name: string; active: boolean }>({
  moduleId,
  rows,
  icon,
  noun,
  addLabel,
  emptyHint,
  searchText,
  detail,
  toggle,
  renderDialog,
}: {
  moduleId: string;
  rows: T[];
  icon: ReactNode;
  noun: string;
  addLabel: string;
  emptyHint: string;
  searchText: (row: T) => string;
  detail: (row: T) => ReactNode;
  toggle: (input: { moduleId: string; id: string; active: boolean }) => Promise<{ ok: true } | { ok: false; error: string }>;
  renderDialog: (item: T | undefined, close: () => void, saved: (item: { name: string }) => void) => ReactNode;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"active" | "archived">("active");
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query);
  const [editing, setEditing] = useState<{ item?: T; key: number } | null>(null);
  const [toggling, setToggling] = useState<T | null>(null);
  const [saving, setSaving] = useState(false);

  const active = rows.filter((r) => r.active).length;
  const shown = useMemo(() => {
    const nq = normalize(q.trim());
    return rows.filter((r) => r.active === (tab === "active") && (!nq || normalize(searchText(r)).includes(nq)));
  }, [rows, tab, q, searchText]);

  const confirmToggle = async () => {
    if (!toggling) return;
    setSaving(true);
    try {
      const res = await toggle({ moduleId, id: toggling.id, active: !toggling.active });
      if (!res.ok) return void toast.error(res.error);
      toast.success(toggling.active ? `${toggling.name}: de baja` : `${toggling.name}: activo de nuevo`);
      setToggling(null);
      router.refresh();
    } catch {
      toast.error("No se pudo conectar. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Card className="mb-4 grid grid-cols-[minmax(0,1fr)] gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <SearchBar value={query} onChange={setQuery} placeholder={`Buscar ${noun}`} aria-label={`Buscar ${noun}`} className="min-w-[min(100%,16rem)] flex-1" />
          <Button size="lg" variant="brand" onClick={() => setEditing({ key: Date.now() })}>
            <Plus /> {addLabel}
          </Button>
        </div>
        <SegmentedControl
          className="justify-self-start"
          aria-label="Lista"
          value={tab}
          onChange={setTab}
          options={[
            { value: "active", label: `Activos (${active})` },
            { value: "archived", label: `De baja (${rows.length - active})` },
          ]}
        />
      </Card>

      <Card className="overflow-hidden">
        {shown.length === 0 ? (
          <EmptyState icon={icon} title={q.trim() ? "Nada coincide con la búsqueda" : tab === "active" ? "La lista está vacía" : "Nada dado de baja"}>
            {tab === "active" && !q.trim() ? emptyHint : null}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {shown.map((r) => (
              <li key={r.id} className="flex min-h-18 flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                <span
                  className={cn(
                    "grid size-11 shrink-0 place-items-center rounded-xl [&_svg]:size-[22px]",
                    r.active ? "bg-brand-50 text-brand-700" : "bg-ink/[0.06] text-ink-3",
                  )}
                >
                  {icon}
                </span>
                <div className="min-w-0 flex-1">
                  <div className={cn("font-semibold", !r.active && "text-ink-2")}>{r.name}</div>
                  <div className="text-sm text-ink-3 tabular-nums">{detail(r)}</div>
                </div>
                <div className="flex gap-2 max-sm:w-full max-sm:justify-end">
                  <Button variant="secondary" onClick={() => setEditing({ item: r, key: Date.now() })}>
                    <Pencil /> Editar
                  </Button>
                  <Button variant={r.active ? "danger-ghost" : "secondary"} onClick={() => setToggling(r)}>
                    {r.active ? <Archive /> : <RotateCcw />} {r.active ? "Dar de baja" : "Reactivar"}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {editing && (
        <div key={editing.key} className="contents">
          {renderDialog(
            editing.item,
            () => setEditing(null),
            (saved) => {
              toast.success(editing.item ? "Cambios guardados" : `${saved.name}: en la lista`);
              setEditing(null);
              router.refresh();
            },
          )}
        </div>
      )}

      <ConfirmDialog
        open={!!toggling}
        onClose={() => !saving && setToggling(null)}
        onConfirm={confirmToggle}
        loading={saving}
        tone={toggling?.active ? "danger" : "primary"}
        title={toggling?.active ? `¿Dar de baja ${toggling.name}?` : `¿Reactivar ${toggling?.name}?`}
        description={
          toggling?.active
            ? "Ya no se podrá elegir en movimientos nuevos. Los registros pasados se conservan y puedes reactivarlo cuando quieras."
            : "Volverá a aparecer al registrar movimientos."
        }
        confirmLabel={toggling?.active ? "Dar de baja" : "Reactivar"}
      />
    </>
  );
}
