"use client";

import { ChevronRight, Search, X } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useMemo, useRef, useState } from "react";
import { ModuleIcon } from "@/lib/module-icons";
import { normalize } from "@/lib/utils";
import { Card, EmptyState } from "@/components/ui/card";
import { FileIcon } from "@/components/documents/file-icon";

export type HomeModule = { id: string; slug: string; number: string; name: string; docCount: number };
export type HomeDoc = { id: string; code: string | null; title: string; mimeType: string; moduleSlug: string; moduleNumber: string; moduleName: string };

const MAX_DOC_RESULTS = 30;

/**
 * Inicio: buscador grande + cuadrícula de módulos con iconos.
 * La búsqueda es instantánea y sin acentos: filtra módulos (número o nombre) y
 * documentos (código o título) de los módulos a los que el usuario tiene acceso.
 */
export function HomeExplorer({ modules, docs, truncated = false }: { modules: HomeModule[]; docs: HomeDoc[]; truncated?: boolean }) {
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query);
  const inputRef = useRef<HTMLInputElement>(null);
  const nq = normalize(q.trim());

  const { mods, hits, total } = useMemo(() => {
    if (!nq) return { mods: modules, hits: [] as HomeDoc[], total: 0 };
    const mods = modules.filter((m) => normalize(`${m.number} ${m.name}`).includes(nq));
    const all = docs.filter((d) => normalize(`${d.code ?? ""} ${d.title}`).includes(nq));
    return { mods, hits: all.slice(0, MAX_DOC_RESULTS), total: all.length };
  }, [modules, docs, nq]);

  return (
    <>
      <div role="search" className="relative mb-6">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-6 -translate-y-1/2 text-ink-3" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar módulo o documento (ej. FCAL-03, limpieza)"
          aria-label="Buscar módulo o documento"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          className="h-14 w-full rounded-2xl bg-surface pr-14 pl-13 text-[17px] shadow-[var(--shadow-card)] ring-1 ring-line ring-inset placeholder:text-ink-3 focus:ring-2 focus:ring-brand-500 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            aria-label="Borrar búsqueda"
            className="pressable absolute top-1/2 right-1.5 grid size-11 -translate-y-1/2 place-items-center rounded-full text-ink-3 hover:bg-ink/[0.05] hover:text-ink"
          >
            <X className="size-5" />
          </button>
        )}
      </div>

      {nq && (
        <section aria-labelledby="doc-hits" className="appear mb-8">
          <h2 id="doc-hits" className="mb-3">
            Documentos
            {total > 0 && <span className="ml-2 text-base font-normal text-ink-3">{total}</span>}
          </h2>
          {hits.length === 0 ? (
            <Card>
              <EmptyState title="Ningún documento coincide">
                {truncated
                  ? "Hay demasiados documentos para buscarlos todos desde Inicio. Abre el módulo y busca ahí."
                  : "Prueba con el código (ej. PCAL-17) o una palabra del título."}
              </EmptyState>
            </Card>
          ) : (
            <Card className="overflow-hidden">
              <ul className="divide-y divide-line">
                {hits.map((d) => (
                  <li key={d.id}>
                    <Link
                      href={`/m/${d.moduleSlug}/docs/${d.id}`}
                      className="pressable flex min-h-16 items-center gap-3.5 px-4 py-3 hover:bg-canvas/70 active:bg-ink/[0.05] active:transform-none"
                    >
                      <FileIcon mimeType={d.mimeType} className="size-7 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          {d.code && <span className="font-mono text-[15px] font-medium text-ink-2">{d.code}</span>}
                          <span className="font-medium">{d.title}</span>
                        </div>
                        <div className="mt-0.5 truncate text-sm text-ink-3">
                          {d.moduleNumber}. {d.moduleName}
                        </div>
                      </div>
                      <ChevronRight className="size-5 shrink-0 text-ink-3" />
                    </Link>
                  </li>
                ))}
              </ul>
              {truncated && (
                <p className="border-t border-line px-4 py-3 text-sm text-ink-3">
                  Inicio busca solo en parte de los documentos. Si no ves el que buscas, búscalo dentro de su módulo.
                </p>
              )}
              {total > hits.length && (
                <p className="border-t border-line px-4 py-3 text-sm text-ink-3">
                  Mostrando {hits.length} de {total}. Escribe más para afinar la búsqueda.
                </p>
              )}
            </Card>
          )}
        </section>
      )}

      {nq && <h2 className="mb-3">Módulos</h2>}
      {mods.length === 0 ? (
        nq ? (
          <p className="text-ink-3">Ningún módulo coincide con “{query}”.</p>
        ) : null
      ) : (
        <ModuleGrid modules={mods} />
      )}
    </>
  );
}

function ModuleGrid({ modules }: { modules: HomeModule[] }) {
  return (
    <ul className="appear grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-4">
      {modules.map((m) => {
        return (
          <li key={m.id}>
            <Link
              href={`/m/${m.slug}`}
              className="lift chrome group flex h-full min-h-36 flex-col gap-3 rounded-[var(--radius-card)] bg-surface p-4 shadow-[var(--shadow-card)] ring-1 ring-line/70 hover:ring-ink/15 sm:p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700">
                  <ModuleIcon number={m.number} className="size-8" strokeWidth={1.75} />
                </div>
                <span className="rounded-lg bg-ink/[0.05] px-2 py-0.5 font-mono text-[15px] font-semibold text-ink-2 tabular-nums">
                  {m.number}
                </span>
              </div>
              <div className="min-w-0">
                <div className="text-[17px] leading-snug font-semibold text-pretty">{m.name}</div>
                <div className="mt-1 text-sm text-ink-3">
                  {m.docCount === 0 ? "Sin documentos" : m.docCount === 1 ? "1 documento" : `${m.docCount} documentos`}
                </div>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
