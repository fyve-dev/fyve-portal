"use client";

import { ChevronRight, Plus, Truck } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { normalize } from "@/lib/utils";
import { ButtonLink } from "@/components/ui/button";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { SearchBar } from "@/components/ui/search-bar";
import { SegmentedControl } from "@/components/ui/segmented";

export type SupplierRow = {
  id: string;
  code: string;
  name: string;
  legalName: string | null;
  rfc: string | null;
  city: string | null;
  phone: string | null;
  active: boolean;
};

type Tab = "active" | "archived";
const RENDER_LIMIT = 100;

export function SupplierList({ suppliers }: { suppliers: SupplierRow[] }) {
  const [tab, setTab] = useState<Tab>("active");
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query);

  const counts = useMemo(
    () => ({ active: suppliers.filter((s) => s.active).length, archived: suppliers.filter((s) => !s.active).length }),
    [suppliers],
  );
  const filtered = useMemo(() => {
    const nq = normalize(q.trim());
    return suppliers
      .filter((s) => s.active === (tab === "active"))
      .filter((s) => !nq || normalize(`${s.code} ${s.name} ${s.legalName ?? ""} ${s.rfc ?? ""}`).includes(nq))
      .sort((a, b) => {
        if (nq && a.code.toLowerCase() === nq) return -1;
        if (nq && b.code.toLowerCase() === nq) return 1;
        return a.name.localeCompare(b.name, "es");
      });
  }, [suppliers, tab, q]);

  return (
    <>
      <div className="mb-4 grid gap-3">
        <SearchBar
          value={query}
          onChange={setQuery}
          placeholder="Nombre comercial, razón social, código o RFC"
          aria-label="Buscar proveedores"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            aria-label="Estado"
            value={tab}
            onChange={setTab}
            options={[
              { value: "active", label: `Activos (${counts.active})` },
              { value: "archived", label: `Archivados (${counts.archived})` },
            ]}
          />
          <ButtonLink href="/admin/proveedores/nuevo" variant="brand">
            <Plus /> Nuevo proveedor
          </ButtonLink>
        </div>
      </div>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState icon={<Truck />} title={q ? "Sin resultados" : "No hay proveedores aquí"}>
            {q && "Prueba con otro nombre comercial, razón social, código o RFC."}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {filtered.slice(0, RENDER_LIMIT).map((s) => (
              <li key={s.id}>
                <Link
                  href={`/admin/proveedores/${s.id}`}
                  className="group flex min-h-18 items-center gap-4 px-4 py-3 transition-colors duration-150 hover:bg-canvas/70 active:bg-canvas sm:px-5"
                >
                  <div className="grid h-11 min-w-11 shrink-0 place-items-center rounded-xl bg-ink/[0.05] px-2 font-mono text-sm text-ink-2 tabular-nums">
                    {s.code}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{s.name}</span>
                      {!s.active && <Badge tone="amber">Archivado</Badge>}
                    </div>
                    {s.legalName && <p className="break-words text-sm text-ink-2">{s.legalName}</p>}
                    <div className="truncate text-sm text-ink-3">{[s.rfc, s.city, s.phone].filter(Boolean).join(" · ") || "Sin datos de contacto"}</div>
                  </div>
                  <ChevronRight className="size-5 shrink-0 text-ink-3" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {filtered.length > RENDER_LIMIT && (
        <p className="mt-4 text-center text-[15px] text-ink-3">
          Mostrando {RENDER_LIMIT} de {filtered.length}. Escribe en el buscador para encontrar el resto.
        </p>
      )}
    </>
  );
}
