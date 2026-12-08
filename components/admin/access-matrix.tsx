"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { saveModuleAccess } from "@/lib/users-actions";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type Perm = "canView" | "canUploadDocs" | "canSubmitForms" | "canSignAsInspector" | "canApprove";
type Row = { moduleId: string; number: string; name: string } & Record<Perm, boolean>;

const COLUMNS: { key: Perm; label: string; help: string }[] = [
  { key: "canView", label: "Ver", help: "Ver el módulo, sus documentos y registros" },
  { key: "canUploadDocs", label: "Documentos", help: "Subir, editar y versionar documentos" },
  { key: "canSubmitForms", label: "Llenar", help: "Llenar registros (formatos)" },
  { key: "canSignAsInspector", label: "Inspector", help: "Firmar registros como inspector" },
  { key: "canApprove", label: "Dirección", help: "Firmar como Director General" },
];

export function AccessMatrix({ userId, initialRows }: { userId: string; initialRows: Row[] }) {
  const router = useRouter();
  const [rows, setRows] = useState(initialRows);
  const [saving, setSaving] = useState(false);
  const dirty = useMemo(() => JSON.stringify(rows) !== JSON.stringify(initialRows), [rows, initialRows]);

  function toggle(moduleId: string, key: Perm, value: boolean) {
    setRows((rs) =>
      rs.map((r) => {
        if (r.moduleId !== moduleId) return r;
        if (key === "canView" && !value)
          return { ...r, canView: false, canUploadDocs: false, canSubmitForms: false, canSignAsInspector: false, canApprove: false };
        // Cualquier permiso implica poder ver.
        return { ...r, [key]: value, canView: key === "canView" ? value : r.canView || value };
      }),
    );
  }

  function toggleColumn(key: Perm) {
    const allOn = rows.every((r) => r[key]);
    for (const r of rows) toggle(r.moduleId, key, !allOn);
  }

  async function save() {
    setSaving(true);
    const res = await saveModuleAccess({
      userId,
      rows: rows.map((r) => ({
        moduleId: r.moduleId,
        canView: r.canView,
        canUploadDocs: r.canUploadDocs,
        canSubmitForms: r.canSubmitForms,
        canSignAsInspector: r.canSignAsInspector,
        canApprove: r.canApprove,
      })),
    });
    setSaving(false);
    if (!res.ok) return toast.error(res.error);
    toast.success("Permisos guardados");
    router.refresh();
  }

  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm">
          <thead>
            <tr className="border-b border-line bg-canvas/60 text-left">
              <th className="px-4 py-2.5 font-medium text-ink-2">Módulo</th>
              {COLUMNS.map((c) => (
                <th key={c.key} className="w-24 px-2 py-2.5 text-center font-medium text-ink-2">
                  <button
                    type="button"
                    title={`${c.help} — clic para marcar/desmarcar todos`}
                    onClick={() => toggleColumn(c.key)}
                    className="rounded-md px-1.5 py-0.5 transition-colors hover:bg-ink/[0.06] hover:text-ink"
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
                <td className="px-4 py-2">
                  <span className="mr-2 font-mono text-[12px] text-ink-3">{r.number}</span>
                  {r.name}
                </td>
                {COLUMNS.map((c) => (
                  <td key={c.key} className="px-2 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={r[c.key]}
                      onChange={(e) => toggle(r.moduleId, c.key, e.target.checked)}
                      aria-label={`${c.help} en ${r.number}. ${r.name}`}
                      className="size-4 cursor-pointer accent-brand-500"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="material sticky bottom-0 flex items-center justify-between gap-3 border-t border-line px-4 py-3">
        <p className="flex items-center gap-2 text-[13px] text-ink-3">
          {dirty && <span className="size-1.5 rounded-full bg-amber-500" aria-hidden />}
          {dirty ? "Tienes cambios sin guardar." : "Sin cambios."}
        </p>
        <div className="flex gap-2">
          {dirty && (
            <Button variant="ghost" onClick={() => setRows(initialRows)} disabled={saving}>
              Descartar
            </Button>
          )}
          <Button onClick={save} disabled={!dirty} loading={saving}>
            {saving ? "Guardando…" : "Guardar permisos"}
          </Button>
        </div>
      </div>
    </Card>
  );
}
