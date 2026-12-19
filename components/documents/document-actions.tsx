"use client";

import { clientErrorMessage, ShownError } from "@/lib/client-errors";
import type { DocumentStatus, DocumentType } from "@prisma/client";
import { Pencil, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { addDocumentVersion, updateDocument } from "@/lib/documents-actions";
import { DOCUMENT_STATUSES, DOCUMENT_TYPES } from "@/lib/documents";
import type { ModuleSection } from "@/lib/modules";
import { formatBytes } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/field";
import { SearchSelect } from "@/components/ui/search-select";
import { SegmentedControl } from "@/components/ui/segmented";
import { Dropzone } from "./dropzone";
import { SectionPicker } from "./section-picker";
import { uploadDocumentFile } from "./upload";

export function NewVersionButton({
  documentId,
  moduleId,
  moduleNumber,
  nextVersion,
}: {
  documentId: string;
  moduleId: string;
  moduleNumber: string;
  nextVersion: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [notes, setNotes] = useState("");
  const [progress, setProgress] = useState<number | null>(null);

  function close() {
    if (progress !== null) return;
    setOpen(false);
    setFile(null);
    setNotes("");
  }

  async function submit() {
    if (!file) return;
    setProgress(0);
    try {
      const uploaded = await uploadDocumentFile(file, { moduleId, moduleNumber, onProgress: setProgress });
      const res = await addDocumentVersion({ documentId, changeNotes: notes, file: uploaded });
      if (!res.ok) throw new ShownError(res.error);
      toast.success(`Versión ${res.data?.version ?? nextVersion} publicada`);
      setProgress(null);
      setOpen(false);
      setFile(null);
      setNotes("");
      router.refresh();
    } catch (e) {
      setProgress(null);
      toast.error(clientErrorMessage(e, "No se pudo publicar la nueva versión. Intenta de nuevo."));
    }
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Upload /> Nueva versión
      </Button>
      <Dialog
        open={open}
        onClose={close}
        dismissible={progress === null}
        title={`Subir versión ${nextVersion}`}
        description="La versión anterior se conserva en el historial."
      >
        <div className="grid gap-4">
          {file ? (
            <div className="flex min-h-16 items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-2 ring-1 ring-line/70">
              <span className="truncate">{file.name}</span>
              <span className="shrink-0 text-ink-3">{formatBytes(file.size)}</span>
              {progress === null && (
                <button
                  type="button"
                  onClick={() => setFile(null)}
                  className="pressable h-11 shrink-0 rounded-xl px-3 font-medium text-brand-700 hover:bg-brand-50 active:bg-brand-100"
                >
                  Cambiar
                </button>
              )}
            </div>
          ) : (
            <Dropzone onFiles={(f) => setFile(f[0])} />
          )}
          <Field label="¿Qué cambió?" hint="Opcional, pero ayuda en auditorías." htmlFor="notes">
            <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} disabled={progress !== null} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={close} disabled={progress !== null}>
              Cancelar
            </Button>
            <Button onClick={submit} disabled={!file} loading={progress !== null}>
              {progress !== null ? <span className="tabular-nums">Subiendo… {Math.round(progress)}%</span> : "Publicar versión"}
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}

type EditableDoc = {
  id: string;
  code: string;
  title: string;
  description: string;
  type: DocumentType;
  status: DocumentStatus;
  section: string;
};

export function EditDocumentButton({ doc, sections = [] }: { doc: EditableDoc; sections?: ModuleSection[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [type, setType] = useState<DocumentType>(doc.type);
  const [status, setStatus] = useState<DocumentStatus>(doc.status);
  const [section, setSection] = useState(doc.section);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setPending(true);
    const res = await updateDocument({
      documentId: doc.id,
      code: String(f.get("code") ?? ""),
      title: String(f.get("title") ?? ""),
      description: String(f.get("description") ?? ""),
      type: f.get("type") as DocumentType,
      status: f.get("status") as DocumentStatus,
      ...(sections.length ? { section } : {}),
    });
    setPending(false);
    if (!res.ok) return toast.error(res.error);
    toast.success("Cambios guardados");
    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <Button
        variant="secondary"
        onClick={() => {
          // Al abrir parte siempre del documento guardado: lo cancelado antes no se arrastra.
          setType(doc.type);
          setStatus(doc.status);
          setSection(doc.section);
          setOpen(true);
        }}
      >
        <Pencil /> Editar
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} dismissible={!pending} title="Editar documento">
        <form onSubmit={onSubmit} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-[9rem_1fr]">
            <Field label="Código" htmlFor="code">
              <Input id="code" name="code" defaultValue={doc.code} className="font-mono" autoCapitalize="characters" autoCorrect="off" spellCheck={false} />
            </Field>
            <Field label="Título" htmlFor="title">
              <Input id="title" name="title" defaultValue={doc.title} required />
            </Field>
          </div>
          {sections.length > 0 && (
            <Field label="Carpeta">
              <SectionPicker sections={sections} value={section} onChange={setSection} disabled={pending} />
            </Field>
          )}
          <Field label="Tipo">
            <SearchSelect
              label="Tipo de documento"
              name="type"
              value={type}
              onChange={(v) => setType(v as DocumentType)}
              options={DOCUMENT_TYPES.map((t) => ({ value: t.value, label: t.label }))}
            />
          </Field>
          <Field label="Estado">
            <SegmentedControl
              aria-label="Estado"
              name="status"
              fullWidth
              value={status}
              onChange={setStatus}
              options={DOCUMENT_STATUSES.map((s) => ({ value: s.value, label: s.label }))}
            />
          </Field>
          <Field label="Descripción" htmlFor="description">
            <Textarea id="description" name="description" defaultValue={doc.description} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={pending}>
              {pending ? "Guardando…" : "Guardar"}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
