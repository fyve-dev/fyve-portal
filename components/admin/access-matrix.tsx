"use client";

import { Apple, Truck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { saveModuleAccess } from "@/lib/users-actions";
import { setModulePermission, type CatalogPermissions, type ModulePermission, type ModulePermissions } from "@/lib/module-access";
import { cn } from "@/lib/utils";
import { ModuleIcon } from "@/lib/module-icons";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";


type Row = { moduleId: string; number: string; name: string } & ModulePermissions;
const COLUMNS: { key: ModulePermission; label: string; help: string }[] = [
  { key: "canView", label: "Ver", help: "Ver documentos y registros" },
  { key: "canUploadDocs", label: "Documentos", help: "Subir, editar y versionar documentos" },
  { key: "canSubmitForms", label: "Formularios", help: "Llenar formularios" },
];

const CATALOGS: { key: keyof CatalogPermissions; label: string; help: string; icon: typeof Apple }[] = [
  { key: "canManageProducts", label: "Productos", help: "Agregar, editar, cambiar fotos y archivar", icon: Apple },
  { key: "canManageSuppliers", label: "Proveedores", help: "Agregar, editar y archivar. Verá RFC y datos de contacto", icon: Truck },
];

export function AccessMatrix({ userId, initialRows, initialCatalogs }: { userId: string; initialRows: Row[]; initialCatalogs: CatalogPermissions }) {
  const router = useRouter();
  const [rows, setRows] = useState(initialRows);
  const [savedRows, setSavedRows] = useState(initialRows);
  const [catalogs, setCatalogs] = useState(initialCatalogs);
  const [savedCatalogs, setSavedCatalogs] = useState(initialCatalogs);
  const [saving, setSaving] = useState(false);
  const dirty = useMemo(
    () => JSON.stringify([rows, catalogs]) !== JSON.stringify([savedRows, savedCatalogs]),
    [rows, savedRows, catalogs, savedCatalogs],
  );

  function toggle(moduleId: string, key: ModulePermission, value: boolean) {
    setRows((rs) => rs.map((r) => r.moduleId === moduleId ? setModulePermission(r, key, value) : r));
  }

  function toggleColumn(key: ModulePermission) {
    setRows((rs) => {
      const value = !rs.every((r) => r[key]);
      return rs.map((r) => setModulePermission(r, key, value));
    });
  }

  async function save() {
    setSaving(true);
    try {
      const res = await saveModuleAccess({ userId, catalogs, rows: rows.map(({ moduleId, canView, canUploadDocs, canSubmitForms }) => ({ moduleId, canView, canUploadDocs, canSubmitForms })) });
      if (!res.ok) return toast.error(res.error);
      setSavedRows(rows);
      setSavedCatalogs(catalogs);
      toast.success("Permisos guardados");
      router.refresh();
    } catch {
      toast.error("No se pudieron guardar los permisos. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-w-0">
      <h3 className="mb-2">Catálogos</h3>
      <Card className="mb-6 divide-y divide-line overflow-clip">
        {CATALOGS.map(({ key, label, help, icon: Icon }) => (
          <label key={key} className="pressable flex min-h-16 cursor-pointer items-center gap-3 px-4 py-3 active:bg-ink/[0.05] sm:px-5">
            <Icon className="size-6 shrink-0 text-ink-3" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-medium">{label}</span>
              <span className="block text-[15px] text-ink-2">{help}</span>
            </span>
            <input
              type="checkbox"
              checked={catalogs[key]}
              disabled={saving}
              onChange={(e) => setCatalogs((c) => ({ ...c, [key]: e.target.checked }))}
              className="size-6 shrink-0 cursor-pointer rounded-md accent-brand-500 disabled:cursor-wait"
            />
          </label>
        ))}
      </Card>
      <h3 className="mb-2">Módulos</h3>
      <Card className="overflow-clip">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[32rem] text-[15px]">
            <caption className="sr-only">Permisos por módulo. Documentos y Formularios requieren Ver.</caption>
            <thead>
              <tr className="border-b border-line bg-canvas/60 text-left">
                <th scope="col" className="sticky left-0 z-10 bg-canvas px-4 py-2 font-medium text-ink-2">Módulo</th>
                {COLUMNS.map((c) => (
                  <th key={c.key} scope="col" className="w-24 px-1 py-1.5 text-center font-medium text-ink-2">
                    <button
                      type="button"
                      disabled={saving}
                      title={`${c.help} — marcar/desmarcar todos`}
                      aria-label={`${c.label}: marcar o desmarcar todos los módulos`}
                      onClick={() => toggleColumn(c.key)}
                      className="pressable min-h-11 min-w-11 rounded-lg px-2 hover:bg-ink/[0.06] hover:text-ink active:bg-ink/10 disabled:opacity-50"
                    >
                      {c.label}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.moduleId} className={cn("transition-colors hover:bg-canvas/70", !r.canView && "text-ink-3")}>
                  <th scope="row" className="sticky left-0 z-10 bg-surface px-4 py-2 text-left font-normal">
                    <span className="flex items-center gap-2.5">
                      <ModuleIcon number={r.number} className="size-6 shrink-0 text-ink-3" />
                      <span>
                        <span className="mr-1.5 font-mono text-[13px] text-ink-3">{r.number}</span>
                        {r.name}
                      </span>
                    </span>
                  </th>
                  {COLUMNS.map((c) => (
                    <td key={c.key} className="p-1 text-center">
                      <label className="pressable grid min-h-13 min-w-11 cursor-pointer place-items-center rounded-lg active:bg-ink/[0.05]">
                        <input
                          type="checkbox"
                          checked={r[c.key]}
                          disabled={saving}
                          onChange={(e) => toggle(r.moduleId, c.key, e.target.checked)}
                          aria-label={`${c.help} en ${r.number}. ${r.name}`}
                          className="size-6 cursor-pointer rounded-md accent-brand-500 disabled:cursor-wait"
                        />
                      </label>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <div className="material sticky bottom-0 z-20 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-5 sm:pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <p role="status" className="flex items-center gap-2 text-[15px] text-ink-3">
          {dirty && <span className="size-2 rounded-full bg-amber-500" aria-hidden />}
          {dirty ? "Tienes cambios sin guardar." : "Sin cambios."}
        </p>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          {dirty && (
            <Button size="lg" variant="ghost" onClick={() => { setRows(savedRows); setCatalogs(savedCatalogs); }} disabled={saving}>Descartar</Button>
          )}
          <Button size="lg" onClick={save} disabled={!dirty || saving} loading={saving}>
            {saving ? "Guardando…" : "Guardar permisos"}
          </Button>
        </div>
      </div>
    </div>
  );
}
