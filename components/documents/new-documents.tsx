"use client";

import { clientErrorMessage, ShownError } from "@/lib/client-errors";
import type { DocumentType } from "@prisma/client";
import { Check, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { createDocument } from "@/lib/documents-actions";
import { DOCUMENT_TYPES, guessFromFileName } from "@/lib/documents";
import type { ModuleSection } from "@/lib/modules";
import { formatBytes } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/field";
import { Dropzone } from "./dropzone";
import { FileIcon } from "./file-icon";
import { SectionPicker } from "./section-picker";
import { uploadDocumentFile } from "./upload";

type Row = {
  key: string;
  file: File;
  code: string;
  title: string;
  type: DocumentType;
  state: "idle" | "uploading" | "done" | "error";
  progress: number;
  error?: string;
};

export function NewDocumentsButton({
  moduleId,
  moduleNumber,
  sections = [],
  defaultSection = "",
}: {
  moduleId: string;
  moduleNumber: string;
  /** Carpetas del módulo, si tiene. */
  sections?: ModuleSection[];
  /** Carpeta desde la que se sube ("4.2"). */
  defaultSection?: string;
}) {
  const [section, setSection] = useState(defaultSection);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);

  const patch = (key: string, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));

  function addFiles(files: File[]) {
    setRows((rs) => [
      ...rs,
      ...files.map((file) => ({
        key: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`,
        file,
        ...guessFromFileName(file.name),
        state: "idle" as const,
        progress: 0,
      })),
    ]);
  }

  function close() {
    if (busy) return;
    setOpen(false);
    setSection(defaultSection);
    setRows([]);
  }

  async function submit() {
    setBusy(true);
    let ok = 0;
    let failed = 0;
    for (const r of rows) {
      if (r.state === "done") continue;
      if (!r.title.trim()) {
        patch(r.key, { state: "error", error: "Falta el título" });
        failed++;
        continue;
      }
      patch(r.key, { state: "uploading", progress: 0, error: undefined });
      try {
        const file = await uploadDocumentFile(r.file, {
          moduleId,
          moduleNumber,
          onProgress: (progress) => patch(r.key, { progress }),
        });
        const res = await createDocument({ moduleId, code: r.code, title: r.title, type: r.type, section, file });
        if (!res.ok) throw new ShownError(res.error);
        patch(r.key, { state: "done", progress: 100 });
        ok++;
      } catch (e) {
        patch(r.key, { state: "error", error: clientErrorMessage(e, "No se pudo subir este documento. Intenta de nuevo.") });
        failed++;
      }
    }
    setBusy(false);
    router.refresh();
    setRows((rs) => rs.filter((r) => r.state !== "done"));
    if (failed === 0) setOpen(false);
    if (ok) toast.success(ok === 1 ? "Documento subido" : `${ok} documentos subidos`);
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus /> Subir documentos
      </Button>
      <Dialog
        open={open}
        onClose={close}
        wide
        dismissible={!busy}
        title="Subir documentos"
        description="Puedes subir varios a la vez. Revisa el código y el título que sugerimos a partir del nombre del archivo."
      >
        <div className="grid gap-4">
          <Dropzone multiple onFiles={addFiles} hint="PDF, Word, Excel, imágenes · hasta 100 MB cada uno" />

          {sections.length > 0 && (
            <Field label="Carpeta">
              <SectionPicker sections={sections} value={section} onChange={setSection} disabled={busy} />
            </Field>
          )}

          {rows.length > 0 && (
            <ul className="grid max-h-[45vh] gap-2 overflow-y-auto">
              {rows.map((r) => (
                <li key={r.key} className="appear rounded-xl bg-canvas p-3 ring-1 ring-line/70">
                  <div className="mb-2 flex min-h-11 items-center gap-2.5 text-[15px] text-ink-2">
                    <FileIcon mimeType={r.file.type} className="size-6 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{r.file.name}</span>
                    <span className="text-ink-3">{formatBytes(r.file.size)}</span>
                    {r.state === "uploading" && (
                      <span className="flex items-center gap-1.5 text-ink-2 tabular-nums">
                        <span className="h-1.5 w-20 overflow-hidden rounded-full bg-ink/10">
                          <span
                            className="block h-full rounded-full bg-brand-500 transition-[width] duration-200 ease-out"
                            style={{ width: `${Math.max(4, r.progress)}%` }}
                          />
                        </span>
                        {Math.round(r.progress)}%
                      </span>
                    )}
                    {r.state === "done" && <Check className="appear size-6 text-brand-600" />}
                    {r.state === "idle" && !busy && (
                      <button
                        type="button"
                        onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                        aria-label="Quitar"
                        className="pressable -mr-1.5 grid size-11 place-items-center rounded-full text-ink-3 hover:bg-ink/[0.06] hover:text-ink"
                      >
                        <X className="size-5" />
                      </button>
                    )}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-[9rem_1fr_11rem]">
                    <Input
                      value={r.code}
                      onChange={(e) => patch(r.key, { code: e.target.value })}
                      placeholder="Código"
                      aria-label="Código"
                      className="font-mono"
                      autoCapitalize="characters"
                      autoCorrect="off"
                      spellCheck={false}
                      disabled={busy}
                    />
                    <Input
                      value={r.title}
                      onChange={(e) => patch(r.key, { title: e.target.value })}
                      placeholder="Título"
                      aria-label="Título"
                      disabled={busy}
                    />
                    <Select
                      value={r.type}
                      onChange={(e) => patch(r.key, { type: e.target.value as DocumentType })}
                      aria-label="Tipo"
                      disabled={busy}
                    >
                      {DOCUMENT_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                  {r.error && <p className="mt-2 text-sm text-red-600">{r.error}</p>}
                </li>
              ))}
            </ul>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={close} disabled={busy}>
              Cancelar
            </Button>
            <Button onClick={submit} loading={busy} disabled={rows.length === 0}>
              {busy ? "Subiendo…" : rows.length > 1 ? `Subir ${rows.length} documentos` : "Subir"}
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
