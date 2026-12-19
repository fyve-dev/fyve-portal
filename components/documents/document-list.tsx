"use client";

import type { DocumentStatus, DocumentType } from "@prisma/client";
import { ChevronRight, Download, FolderOpen, Search, X } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useMemo, useRef, useState } from "react";
import { DOCUMENT_TYPES, statusMeta, typeLabel } from "@/lib/documents";
import { cn, formatDate, normalize } from "@/lib/utils";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { SegmentedControl } from "@/components/ui/segmented";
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

type StatusFilter = "ACTIVOS" | "EN_REVISION" | "OBSOLETO" | "TODOS";

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "ACTIVOS", label: "Vigentes" },
  { value: "EN_REVISION", label: "En revisión" },
  { value: "OBSOLETO", label: "Obsoletos" },
  { value: "TODOS", label: "Todos" },
];

export function DocumentList({ moduleSlug, rows, canUpload, emptyTitle = "Este módulo aún no tiene documentos" }: { moduleSlug: string; rows: DocRow[]; canUpload: boolean; emptyTitle?: string }) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState<"" | DocumentType>("");
  // "Vigentes" incluye los que están en revisión: lo que hoy se usa en planta.
  const [status, setStatus] = useState<StatusFilter>("ACTIVOS");
  const q = useDeferredValue(query);
  const inputRef = useRef<HTMLInputElement>(null);

  // Solo mostramos los tipos que existen en el módulo, con su cantidad.
  const typeCounts = useMemo(() => {
    const m = new Map<DocumentType, number>();
    for (const r of rows) m.set(r.type, (m.get(r.type) ?? 0) + 1);
    return DOCUMENT_TYPES.filter((t) => m.has(t.value)).map((t) => ({ ...t, count: m.get(t.value)! }));
  }, [rows]);

  const filtered = useMemo(() => {
    const nq = normalize(q.trim());
    return rows.filter((r) => {
      if (type && r.type !== type) return false;
      if (status === "ACTIVOS" && r.status === "OBSOLETO") return false;
      if ((status === "EN_REVISION" || status === "OBSOLETO") && r.status !== status) return false;
      if (nq && !normalize(`${r.code ?? ""} ${r.title} ${r.fileName}`).includes(nq)) return false;
      return true;
    });
  }, [rows, q, type, status]);

  if (rows.length === 0) {
    return (
      <Card>
        <EmptyState icon={<FolderOpen />} title={emptyTitle}>
          {canUpload ? "Usa “Subir documentos” para cargar manuales, procedimientos y fichas." : null}
        </EmptyState>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <div className="chrome grid grid-cols-1 gap-3 border-b border-line p-4 sm:p-5">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-ink-3" />
          <input
            ref={inputRef}
            type="search"
            placeholder="Buscar por código o nombre"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Buscar documentos"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
            className="h-12 w-full rounded-xl bg-ink/[0.05] pr-12 pl-11 text-[17px] placeholder:text-ink-3 focus:bg-surface focus:ring-2 focus:ring-brand-500 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              aria-label="Borrar búsqueda"
              className="pressable absolute top-1/2 right-0.5 grid size-11 -translate-y-1/2 place-items-center rounded-full text-ink-3 hover:text-ink"
            >
              <X className="size-5" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl
            aria-label="Estado"
            value={status}
            onChange={setStatus}
            options={STATUS_OPTIONS}
            className="max-w-full max-sm:[&_button]:px-1 max-sm:[&_button]:text-[14px]"
          />
        </div>
        {typeCounts.length > 1 && (
          <div className="scroll-x -mx-4 flex gap-2 px-4 sm:-mx-5 sm:px-5" role="group" aria-label="Tipo de documento">
            <Chip active={type === ""} onClick={() => setType("")}>
              Todos los tipos
            </Chip>
            {typeCounts.map((t) => (
              <Chip key={t.value} active={type === t.value} onClick={() => setType(type === t.value ? "" : t.value)}>
                {t.label}
                <span className={cn("tabular-nums", type === t.value ? "text-white/75" : "text-ink-3")}>{t.count}</span>
              </Chip>
            ))}
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="Sin resultados">Prueba con otra búsqueda o cambia los filtros.</EmptyState>
      ) : (
        <ul className="divide-y divide-line">
          {filtered.map((r) => {
            const st = statusMeta(r.status);
            return (
              <li
                key={r.id}
                className="group relative flex min-h-18 items-center gap-3.5 px-4 py-3 sm:px-5 transition-colors duration-150 hover:bg-canvas/70 active:bg-ink/[0.05]"
              >
                <FileIcon mimeType={r.mimeType} className="size-7 shrink-0" />
                <Link href={`/m/${moduleSlug}/docs/${r.id}`} className="min-w-0 flex-1 after:absolute after:inset-0 after:content-['']">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    {r.code && <span className="font-mono text-[15px] font-medium text-ink-2">{r.code}</span>}
                    <span className="font-medium">{r.title}</span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-ink-3">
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
                  className="hidden size-5 shrink-0 text-ink-3 transition-transform duration-200 ease-out group-hover:translate-x-0.5 sm:block"
                />
                {r.versionId && (
                  <a
                    href={`/api/files/${r.versionId}?download=1`}
                    className="pressable grid size-11 shrink-0 place-items-center rounded-xl text-ink-3 hover:bg-ink/[0.06] hover:text-ink active:bg-ink/10"
                    aria-label={`Descargar ${r.title}`}
                    style={{ position: "relative", zIndex: 1 }}
                    title="Descargar"
                  >
                    <Download className="size-5" />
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

/** Chip de filtro: 44 px de alto, se desplaza en horizontal si no caben. */
function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "pressable inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[15px] font-medium whitespace-nowrap",
        active ? "bg-ink text-white" : "bg-surface text-ink-2 ring-1 ring-line ring-inset hover:text-ink hover:ring-ink/20",
      )}
    >
      {children}
    </button>
  );
}
