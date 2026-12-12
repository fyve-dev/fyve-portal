"use client";

import { ChevronRight, ClipboardList, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useDeferredValue, useMemo, useState, useTransition, type ReactNode } from "react";
import {
  activeFilterCount,
  DOC_TYPES,
  EMPTY_FILTERS,
  ENTRY_STATUS,
  filtersToSearch,
  formatISODate,
  formatMoney,
  formatQty,
  shortFolio,
  UNITS,
  type DocTypeKey,
  type EntryFilters,
  type EntryStatusKey,
  type UnitKey,
} from "@/lib/entries";
import { cn, normalize } from "@/lib/utils";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { SearchSelect, type SearchOption } from "@/components/ui/search-select";
import { SearchBar } from "@/components/ui/search-bar";
import { SegmentedControl } from "@/components/ui/segmented";
import { Spinner } from "@/components/ui/spinner";

export type EntryRow = {
  id: string;
  formatCode: string;
  folio: number;
  date: string;
  docType: DocTypeKey;
  docNumber: string;
  productCode: string;
  productName: string;
  supplierName: string;
  quantity: string;
  unit: UnitKey;
  total: string;
  lot: string;
  receivedBy: string;
  conforming: boolean;
  voided: boolean;
};

export type FilterOptions = { products: SearchOption[]; suppliers: SearchOption[]; users: SearchOption[] };

export function EntryList({
  moduleSlug,
  rows,
  total,
  sumTotal,
  truncated,
  filters,
  options,
  today,
}: {
  moduleSlug: string;
  rows: EntryRow[];
  total: number;
  /** Suma de importes (sin anuladas) de todo lo filtrado. */
  sumTotal: string;
  truncated: boolean;
  filters: EntryFilters;
  options: FilterOptions;
  today: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query);

  // Mientras carga un cambio, los filtros que se ven son los pedidos (no los de las props),
  // y el siguiente toque parte de ellos: así dos toques rápidos no se pisan.
  const [requested, setRequested] = useState<EntryFilters | null>(null);
  const f = pending && requested ? requested : filters;

  const apply = (patch: Partial<EntryFilters>) => {
    const next = { ...f, ...patch };
    setRequested(next);
    const qs = filtersToSearch(next);
    startTransition(() => router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false }));
  };
  const clearAll = () => {
    setQuery("");
    apply(EMPTY_FILTERS);
  };

  // Desde/Hasta: elegir solo "Desde" filtra ese día; después se puede abrir "Hasta".
  const onFrom = (v: string) => apply({ from: v, to: f.to && f.to < v ? v : f.to });
  const onTo = (v: string) => apply({ to: v, from: f.from && f.from > v ? v : f.from });

  const active = activeFilterCount(f) + (query.trim() ? 1 : 0);
  const anything = active > 0 || query.trim() !== "";
  // Solo cambió el Estado (No conformes / Anuladas): no es "sin resultados por filtros".
  const onlyStatus = !query.trim() && active === (f.status !== "ok" ? 1 : 0);

  const filtered = useMemo(() => {
    const nq = normalize(q.trim());
    if (!nq) return rows;
    return rows.filter((r) =>
      normalize(`${r.productName} ${r.productCode} ${r.supplierName} ${r.docNumber} ${r.lot} ${shortFolio(r.folio, r.conforming)} ${r.receivedBy}`).includes(nq),
    );
  }, [rows, q]);

  const allProducts: SearchOption[] = useMemo(() => [{ value: "", label: "Todos los productos" }, ...options.products], [options.products]);
  const allSuppliers: SearchOption[] = useMemo(() => [{ value: "", label: "Todos los proveedores" }, ...options.suppliers], [options.suppliers]);
  const allUsers: SearchOption[] = useMemo(() => [{ value: "", label: "Todas las personas" }, ...options.users], [options.users]);

  return (
    <>
      <Card className="mb-4 grid gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <SearchBar
            value={query}
            onChange={setQuery}
            placeholder="Buscar producto, proveedor, documento, lote o folio"
            aria-label="Buscar entradas"
            className="min-w-[min(100%,18rem)] flex-1"
          />
          {anything && (
            <Button variant="secondary" onClick={clearAll} className="shrink-0">
              <X /> Limpiar filtros{active > 0 && <span className="tabular-nums"> ({active})</span>}
            </Button>
          )}
        </div>

        <div className="grid gap-x-3 gap-y-3 sm:grid-cols-2 xl:grid-cols-4">
          <FilterField label="Desde">
            <DatePicker compact label="Desde" placeholder="Cualquier fecha" value={f.from} max={today} onChange={onFrom} onClear={() => apply({ from: "" })} />
          </FilterField>
          <FilterField label="Hasta">
            <DatePicker compact label="Hasta" placeholder="Cualquier fecha" value={f.to} min={f.from || undefined} max={today} onChange={onTo} onClear={() => apply({ to: "" })} />
          </FilterField>
          <FilterField label="Producto">
            <SearchSelect
              label="Producto"
              value={f.product}
              onChange={(v) => apply({ product: v })}
              options={allProducts}
              searchPlaceholder="Buscar por nombre o código"
              className={cn(f.product && activeRing)}
            />
          </FilterField>
          <FilterField label="Proveedor">
            <SearchSelect
              label="Proveedor"
              value={f.supplier}
              onChange={(v) => apply({ supplier: v })}
              options={allSuppliers}
              searchPlaceholder="Buscar por nombre o clave"
              className={cn(f.supplier && activeRing)}
            />
          </FilterField>
        </div>

        <div className="flex flex-wrap items-end gap-x-3 gap-y-3">
          <FilterField label="Recibió" className="w-full sm:w-64">
            <SearchSelect
              label="Recibió"
              value={f.user}
              onChange={(v) => apply({ user: v })}
              options={allUsers}
              searchPlaceholder="Buscar persona"
              className={cn(f.user && activeRing)}
            />
          </FilterField>
          <FilterField label="Formato">
            <SegmentedControl
              aria-label="Formato"
              value={f.line}
              onChange={(v) => apply({ line: v })}
              options={[
                { value: "all", label: "Todos" },
                { value: "VENTA_GENERAL", label: "Venta general" },
                { value: "FOOD_SERVICE", label: "Food Service" },
              ]}
            />
          </FilterField>
          <FilterField label="Estado">
            <SegmentedControl
              aria-label="Estado"
              value={f.status}
              onChange={(v) => apply({ status: v })}
              options={(Object.keys(ENTRY_STATUS) as EntryStatusKey[]).map((k) => ({ value: k, label: ENTRY_STATUS[k] }))}
            />
          </FilterField>
          {pending && <Spinner className="mb-3 size-5 text-ink-3" />}
        </div>
      </Card>

      <Card className={cn("overflow-hidden transition-opacity", pending && "opacity-60")}>
        {filtered.length === 0 ? (
          <EmptyState
            icon={<ClipboardList />}
            title={onlyStatus || !anything ? `Aún no hay entradas ${STATUS_NOUN[f.status]}` : `Sin entradas ${STATUS_NOUN[f.status]} con estos filtros`}
          >
            {q && truncated
              ? "La búsqueda solo revisa las 500 entradas más recientes. Elige fechas, producto o proveedor para buscar más atrás."
              : onlyStatus || !anything
                ? STATUS_EMPTY[f.status]
                : "Cambia o quita algún filtro para ver más registros."}
            {anything && !onlyStatus && (
              <div className="mt-4">
                <Button variant="secondary" onClick={clearAll}>
                  <X /> Limpiar filtros
                </Button>
              </div>
            )}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {filtered.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/m/${moduleSlug}/entradas/${r.id}`}
                  className="group flex min-h-20 items-center gap-4 px-4 py-3.5 transition-colors duration-150 hover:bg-canvas/70 active:bg-canvas sm:px-5"
                >
                  <div className="hidden w-20 shrink-0 text-center sm:block">
                    <div className="text-[13px] text-ink-3">{r.formatCode}</div>
                    <div className={cn("font-mono text-[15px] font-medium tabular-nums", !r.conforming && "text-red-700")}>
                      {shortFolio(r.folio, r.conforming)}
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={cn("font-semibold", r.voided && "text-ink-3 line-through")}>{r.productName}</span>
                      <span className="text-[15px] text-ink-2 tabular-nums">
                        {formatQty(Number(r.quantity))} {UNITS[r.unit].short}
                      </span>
                      {r.voided && <Badge tone="neutral">Anulada</Badge>}
                      {!r.conforming && <Badge tone="red">No conforme</Badge>}
                    </div>
                    <div className="mt-0.5 truncate text-sm text-ink-3">
                      {formatISODate(r.date)} · {r.supplierName} · {DOC_TYPES[r.docType]} {r.docNumber}
                    </div>
                    <div className="mt-0.5 text-sm text-ink-3">
                      Lote <span className="font-medium text-ink-2 tabular-nums">{r.lot}</span> · Recibió {r.receivedBy}
                      <span className={cn("sm:hidden", !r.conforming && "text-red-700")}> · {shortFolio(r.folio, r.conforming)}</span>
                    </div>
                  </div>
                  <div className="hidden text-right font-semibold tabular-nums md:block">{formatMoney(Number(r.total))}</div>
                  <ChevronRight className="size-5 shrink-0 text-ink-3" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <p className="mt-3 text-center text-[15px] text-ink-3 tabular-nums">
        {q.trim()
          ? `${filtered.length} de ${rows.length} ${rows.length === 1 ? "entrada" : "entradas"} coinciden con “${q.trim()}”`
          : truncated
            ? `Mostrando las ${rows.length} más recientes de ${total}. Usa los filtros para ver las demás.`
            : `${total} ${total === 1 ? "entrada" : "entradas"} ${total === 1 ? STATUS_NOUN_ONE[f.status] : STATUS_NOUN[f.status]}`}
        {!q.trim() && total > 0 && f.status !== "void" && <> · {formatMoney(Number(sumTotal))} sin contar anuladas</>}
      </p>
    </>
  );
}

/** "entradas conformes", "entradas no conformes", "entradas anuladas". */
const STATUS_NOUN: Record<EntryStatusKey, string> = { ok: "conformes", nc: "no conformes", void: "anuladas" };
const STATUS_EMPTY: Record<EntryStatusKey, string> = {
  ok: "Cuando se registre la primera entrada conforme aparecerá aquí.",
  nc: "Aquí aparecen las entradas que no pasaron la revisión de calidad. No entran al almacén.",
  void: "Aquí aparecen las entradas que un administrador anuló.",
};
const STATUS_NOUN_ONE: Record<EntryStatusKey, string> = { ok: "conforme", nc: "no conforme", void: "anulada" };

/** Un filtro activo se marca con el anillo de marca, como un campo seleccionado. */
const activeRing = "ring-2 ring-brand-500/70 bg-brand-50/40";

function FilterField({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("grid min-w-0 gap-1.5", className)}>
      <span className="px-1 text-[13px] font-semibold text-ink-2">{label}</span>
      {children}
    </div>
  );
}
