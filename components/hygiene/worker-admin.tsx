"use client";

import { Pencil, RotateCcw, UserMinus, UserPlus, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDeferredValue, useMemo, useState } from "react";
import { toast } from "sonner";
import { formatISODate } from "@/lib/entries";
import { setWorkerActive, type WorkerData } from "@/lib/hygiene-actions";
import { initials } from "@/lib/hygiene";
import { cn, normalize } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { SearchBar } from "@/components/ui/search-bar";
import { SegmentedControl } from "@/components/ui/segmented";
import { WorkerNameDialog } from "./worker-dialog";

export type WorkerRow = { id: string; name: string; active: boolean; checks: number; lastSeen: string | null };

export function WorkerAdmin({ moduleId, rows }: { moduleId: string; rows: WorkerRow[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<"active" | "archived">("active");
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query);
  // Diálogo de nombre: null = cerrado; {} = agregar; { worker } = renombrar.
  const [editing, setEditing] = useState<{ worker?: WorkerData; key: number } | null>(null);
  const [toggling, setToggling] = useState<WorkerRow | null>(null);
  const [saving, setSaving] = useState(false);

  const counts = { active: rows.filter((r) => r.active).length, archived: rows.filter((r) => !r.active).length };
  const shown = useMemo(() => {
    const nq = normalize(q.trim());
    return rows.filter((r) => r.active === (tab === "active") && (!nq || normalize(r.name).includes(nq)));
  }, [rows, tab, q]);

  const confirmToggle = async () => {
    if (!toggling) return;
    setSaving(true);
    try {
      const res = await setWorkerActive({ moduleId, id: toggling.id, active: !toggling.active });
      if (!res.ok) return void toast.error(res.error);
      toast.success(toggling.active ? `${toggling.name} dado de baja` : `${toggling.name} reactivado`);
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
      <Card className="mb-4 grid gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <SearchBar
            value={query}
            onChange={setQuery}
            placeholder="Buscar trabajador"
            aria-label="Buscar trabajador"
            autoCapitalize="words"
            className="min-w-[min(100%,16rem)] flex-1"
          />
          <Button size="lg" variant="brand" onClick={() => setEditing({ key: Date.now() })}>
            <UserPlus /> Agregar trabajador
          </Button>
        </div>
        <SegmentedControl
          className="justify-self-start"
          aria-label="Lista"
          value={tab}
          onChange={setTab}
          options={[
            { value: "active", label: `Activos (${counts.active})` },
            { value: "archived", label: `De baja (${counts.archived})` },
          ]}
        />
      </Card>

      <Card className="overflow-hidden">
        {shown.length === 0 ? (
          <EmptyState icon={<Users />} title={q.trim() ? "Nadie coincide con la búsqueda" : tab === "active" ? "Aún no hay trabajadores" : "Nadie dado de baja"}>
            {tab === "active" && !q.trim() ? "Agrega a las personas que se revisan cada mañana." : null}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {shown.map((w) => (
              <li key={w.id} className="flex min-h-18 flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                <span
                  className={cn(
                    "grid size-11 shrink-0 place-items-center rounded-full text-[15px] font-bold",
                    w.active ? "bg-brand-50 text-brand-700" : "bg-ink/[0.06] text-ink-3",
                  )}
                >
                  {initials(w.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className={cn("truncate font-semibold", !w.active && "text-ink-2")}>{w.name}</div>
                  <div className="text-sm text-ink-3 tabular-nums">
                    {w.checks === 0 ? "Sin revisiones" : `${w.checks} ${w.checks === 1 ? "revisión" : "revisiones"}`}
                    {w.lastSeen && ` · última ${formatISODate(w.lastSeen)}`}
                  </div>
                </div>
                <div className="flex gap-2 max-sm:w-full max-sm:justify-end">
                  <Button variant="secondary" onClick={() => setEditing({ worker: { id: w.id, name: w.name }, key: Date.now() })}>
                    <Pencil /> Nombre
                  </Button>
                  {w.active ? (
                    <Button variant="danger-ghost" onClick={() => setToggling(w)}>
                      <UserMinus /> Dar de baja
                    </Button>
                  ) : (
                    <Button variant="secondary" onClick={() => setToggling(w)}>
                      <RotateCcw /> Reactivar
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {editing && (
        <WorkerNameDialog
          key={editing.key}
          open
          onClose={() => setEditing(null)}
          moduleId={moduleId}
          worker={editing.worker}
          onSaved={(w) => {
            toast.success(editing.worker ? "Nombre actualizado" : `${w.name} agregado`);
            setEditing(null);
            router.refresh();
          }}
        />
      )}

      <ConfirmDialog
        open={!!toggling}
        onClose={() => !saving && setToggling(null)}
        onConfirm={confirmToggle}
        loading={saving}
        tone={toggling?.active ? "danger" : "primary"}
        title={toggling?.active ? `¿Dar de baja a ${toggling.name}?` : `¿Reactivar a ${toggling?.name}?`}
        description={
          toggling?.active
            ? "Ya no aparecerá en la revisión diaria. Sus revisiones pasadas se conservan y puedes reactivarlo cuando quieras."
            : "Volverá a aparecer en la revisión diaria."
        }
        confirmLabel={toggling?.active ? "Dar de baja" : "Reactivar"}
      />
    </>
  );
}
