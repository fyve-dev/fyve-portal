"use client";

import type { DocumentStatus, DocumentType } from "@prisma/client";
import { ChevronRight, Download, FolderOpen, Search } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { DOCUMENT_STATUSES, DOCUMENT_TYPES, statusMeta, typeLabel } from "@/lib/documents";
import { formatDate } from "@/lib/utils";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/field";
import { FileIcon } from "./file-icon";

export type DocRow = {
  id: string;
  code: string | null;
  title: string;
  type: DocumentType;
  status: DocumentStatus;
  version: number;
  versionId: string | null;
  fileName: string;
  mimeType: string;
  updatedAt: string;
};

const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

export function DocumentList({ moduleSlug, rows, canUpload }: { moduleSlug: string; rows: DocRow[]; canUpload: boolean }) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState<"" | DocumentType>("");
  const [status, setStatus] = useState<"" | DocumentStatus | "ACTIVOS">("ACTIVOS");
  const q = useDeferredValue(query);

  const filtered = useMemo(() => {
    const nq = normalize(q.trim());
    return rows.filter((r) => {
      if (type && r.type !== type) return false;
      if (status === "ACTIVOS" ? r.status === "OBSOLETO" : status && r.status !== status) return false;
      if (nq && !normalize(`${r.code ?? ""} ${r.title} ${r.fileName}`).includes(nq)) return false;
      return true;
    });
  }, [rows, q, type, status]);

  if (rows.length === 0) {
    return (
      <Card>
        <EmptyState icon={<FolderOpen />} title="Este módulo aún no tiene documentos">
          {canUpload ? "Usa “Subir documentos” para cargar manuales, procedimientos y fichas." : null}
        </EmptyState>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" />
          <Input
            type="search"
            placeholder="Buscar por código o nombre"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-9 pl-9"
            aria-label="Buscar documentos"
          />
        </div>
        <Select value={type} onChange={(e) => setType(e.target.value as DocumentType | "")} className="h-9 w-auto" aria-label="Tipo">
          <option value="">Todos los tipos</option>
          {DOCUMENT_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </Select>
        <Select
          value={status}
          onChange={(e) => setStatus(e.target.value as typeof status)}
          className="h-9 w-auto"
          aria-label="Estado"
        >
          <option value="ACTIVOS">Vigentes y en revisión</option>
          <option value="">Todos los estados</option>
          {DOCUMENT_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="Sin resultados">Prueba con otra búsqueda o cambia los filtros.</EmptyState>
      ) : (
        <ul className="divide-y divide-line">
          {filtered.map((r) => {
            const st = statusMeta(r.status);
            return (
              <li key={r.id} className="group relative flex items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-canvas/70">
                <FileIcon mimeType={r.mimeType} className="size-5 shrink-0" />
                <Link href={`/m/${moduleSlug}/docs/${r.id}`} className="min-w-0 flex-1 after:absolute after:inset-0 after:content-['']">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    {r.code && <span className="font-mono text-[13px] font-medium text-ink-2">{r.code}</span>}
                    <span className="font-medium">{r.title}</span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-ink-3">
                    <span>{typeLabel(r.type)}</span>
                    <span aria-hidden>·</span>
                    <span>v{r.version}</span>
                    <span aria-hidden>·</span>
                    <span>{formatDate(new Date(r.updatedAt))}</span>
                  </div>
                </Link>
                {r.status !== "VIGENTE" && <Badge tone={st.tone}>{st.label}</Badge>}
                <ChevronRight
                  aria-hidden
                  className="hidden size-4 shrink-0 text-ink-3 transition-transform duration-200 ease-out group-hover:translate-x-0.5 sm:block"
                />
                {r.versionId && (
                  <a
                    href={`/api/files/${r.versionId}?download=1`}
                    className="pressable grid size-9 shrink-0 place-items-center rounded-lg text-ink-3 hover:bg-ink/[0.06] hover:text-ink active:bg-ink/10"
                    aria-label={`Descargar ${r.title}`}
                    style={{ position: "relative", zIndex: 1 }}
                    title="Descargar"
                  >
                    <Download className="size-4" />
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
