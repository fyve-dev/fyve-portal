"use client";

import {
  Check,
  CircleCheckBig,
  ClipboardCheck,
  FileText,
  ReceiptText,
  PackageSearch,
  Store,
  Truck,
  TriangleAlert,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useDeferredValue, useMemo, useRef, useState, type ReactNode } from "react";
import {
  CHECK_KEYS,
  CHECKS,
  computeTotal,
  entryNumbersSchema,
  DOC_TYPES,
  formatMoney,
  LINES,
  UNIT_KEYS,
  UNITS,
  type CheckKey,
  type DocTypeKey,
  type EntryLineKey,
  type UnitKey,
  quantityDecimals,
} from "@/lib/entries";
import { cn, normalize } from "@/lib/utils";
import { ProductThumb } from "@/components/catalog/product-thumb";
import { Textarea } from "@/components/ui/field";
import { DatePicker } from "@/components/ui/date-picker";
import { applyKey, NumericKeypad } from "@/components/ui/numeric-keypad";
import { SearchBar } from "@/components/ui/search-bar";
import { EmptyState } from "@/components/ui/card";
import type { WizardProduct, WizardSupplier } from "./entry-wizard";

// ───────────────────────── Lenguaje visual compartido ─────────────────────────
// Todo lo que se toca se ve "elevado" (borde + sombra); lo elegido, teñido con palomita;
// los campos, con borde visible; las secciones, como listas agrupadas de iPadOS.

export const ui = {
  raised:
    "bg-surface ring-1 ring-inset ring-ink/[0.13] shadow-[0_1px_2px_rgb(0_0_0/0.05),0_4px_10px_-6px_rgb(0_0_0/0.12)] hover:ring-ink/25",
  selected: "bg-brand-50 ring-2 ring-inset ring-brand-500 shadow-[0_0_0_4px_var(--color-brand-100)]",
  field:
    "rounded-xl bg-surface ring-1 ring-inset ring-ink/[0.16] shadow-[inset_0_1px_2px_rgb(0_0_0/0.05)] focus-within:ring-2 focus-within:ring-brand-500",
  group: "overflow-hidden rounded-2xl bg-surface ring-1 ring-ink/[0.09] shadow-[var(--shadow-card)]",
  label: "mb-2 block px-1 text-[15px] font-semibold text-ink-2",
};

function RadioDot({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-6 shrink-0 place-items-center rounded-full transition-colors",
        on ? "bg-brand-500 text-white" : "bg-surface ring-2 ring-ink/20 ring-inset",
      )}
    >
      {on && <Check className="size-4" strokeWidth={3} />}
    </span>
  );
}

/** Opción grande tipo radio (≤ 5 opciones): icono, título, subtítulo y punto de selección. */
function OptionCard({
  selected,
  onClick,
  icon,
  title,
  subtitle,
}: {
  selected: boolean;
  onClick: () => void;
  icon?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      className={cn(
        "pressable flex min-h-[4.5rem] w-full items-center gap-3.5 rounded-2xl px-4 py-3 text-left transition-[box-shadow,background-color]",
        selected ? ui.selected : ui.raised,
      )}
    >
      {icon && (
        <span
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-xl transition-colors [&_svg]:size-[22px]",
            selected ? "bg-brand-500 text-white" : "bg-ink/[0.05] text-ink-2",
          )}
        >
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] leading-tight font-semibold">{title}</span>
        {subtitle && <span className="mt-0.5 block text-[14px] text-ink-3">{subtitle}</span>}
      </span>
      <RadioDot on={selected} />
    </button>
  );
}

export function ProductBanner({ product }: { product: WizardProduct }) {
  return (
    <div className={cn(ui.group, "flex items-center gap-3.5 p-2.5")}>
      <ProductThumb product={product} sizes="48px" className="size-12 shrink-0 bg-canvas text-xl" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-lg leading-tight font-semibold">{product.name}</div>
        <div className="text-[15px] text-ink-3 tabular-nums">Código {product.code}</div>
      </div>
    </div>
  );
}

// ───────────────────────── Paso 1: documento ─────────────────────────

const LINE_ICONS: Record<EntryLineKey, ReactNode> = { VENTA_GENERAL: <Store />, FOOD_SERVICE: <UtensilsCrossed /> };
const DOC_ICONS: Record<DocTypeKey, ReactNode> = { REMISION: <FileText />, FACTURA: <ReceiptText /> };

export function DocumentStep({
  line,
  date,
  today,
  docType,
  docNumber,
  onLine,
  onDate,
  onDocType,
  onDocNumber,
  onEnter,
}: {
  line: EntryLineKey;
  date: string;
  today: string;
  docType: DocTypeKey | "";
  docNumber: string;
  onLine: (v: EntryLineKey) => void;
  onDate: (v: string) => void;
  onDocType: (v: DocTypeKey) => void;
  onDocNumber: (v: string) => void;
  onEnter: () => void;
}) {
  const numberRef = useRef<HTMLInputElement>(null);
  return (
    <div className="grid gap-6">
      <section>
        <span id="line-h" className={ui.label}>
          Tipo de recepción
        </span>
        <div role="radiogroup" aria-labelledby="line-h" className="grid gap-3 sm:grid-cols-2">
          {(Object.keys(LINES) as EntryLineKey[]).map((k) => (
            <OptionCard
              key={k}
              selected={line === k}
              onClick={() => onLine(k)}
              icon={LINE_ICONS[k]}
              title={LINES[k].label}
              subtitle={`${LINES[k].formatCode} · ${LINES[k].place}`}
            />
          ))}
        </div>
      </section>

      <section>
        <span id="doc-h" className={ui.label}>
          Documento del proveedor
        </span>
        <div role="radiogroup" aria-labelledby="doc-h" className="grid grid-cols-2 gap-3">
          {(Object.keys(DOC_TYPES) as DocTypeKey[]).map((k) => (
            <OptionCard
              key={k}
              selected={docType === k}
              icon={DOC_ICONS[k]}
              title={DOC_TYPES[k]}
              onClick={() => {
                onDocType(k);
                // Dentro del toque: iOS solo abre el teclado si el foco viene de un gesto.
                numberRef.current?.focus();
              }}
            />
          ))}
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,17rem)]">
        <label>
          <span className={ui.label}>Número de {docType ? DOC_TYPES[docType].toLowerCase() : "remisión o factura"}</span>
          <span className={cn(ui.field, "flex h-14 items-center px-4")}>
            <input
              ref={numberRef}
              value={docNumber}
              onChange={(e) => onDocNumber(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.currentTarget.blur();
                  onEnter();
                }
              }}
              placeholder="Ej. A-10234"
              maxLength={40}
              autoCapitalize="characters"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="next"
              className="h-full w-full bg-transparent text-xl font-semibold tracking-wide placeholder:font-normal placeholder:text-ink-3/70 focus:outline-none"
            />
          </span>
        </label>
        <div>
          <span className={ui.label}>Fecha de entrada</span>
          <DatePicker label="Fecha de entrada" value={date} max={today} bottomInset={96} onChange={onDate} />
        </div>
      </div>
    </div>
  );
}

// ───────────────────────── Paso 2: producto ─────────────────────────

function searchProducts(products: WizardProduct[], q: string) {
  const nq = normalize(q.trim());
  if (!nq) return products;
  const exact = products.filter((p) => p.code.toLowerCase() === nq);
  const rest = products.filter((p) => p.code.toLowerCase() !== nq && normalize(`${p.name} ${p.code}`).includes(nq));
  // Primero los que empiezan con lo escrito ("plá" → Plátano antes que Jugo de plátano).
  rest.sort((a, b) => Number(!normalize(a.name).startsWith(nq)) - Number(!normalize(b.name).startsWith(nq)));
  return [...exact, ...rest];
}

function ProductCard({ product, selected, onPick }: { product: WizardProduct; selected: boolean; onPick: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onPick}
        aria-pressed={selected}
        className={cn(
          "pressable relative flex h-full min-h-32 w-full flex-col items-center gap-1.5 rounded-2xl p-3 text-center",
          selected ? ui.selected : ui.raised,
        )}
      >
        {selected && (
          <span className="absolute top-2 right-2">
            <RadioDot on />
          </span>
        )}
        <ProductThumb product={product} sizes="96px" className="aspect-square w-full max-w-20 text-2xl" />
        <span className="line-clamp-2 text-[15px] leading-snug font-semibold">{product.name}</span>
        <span className="text-[13px] text-ink-3 tabular-nums">Código {product.code}</span>
      </button>
    </li>
  );
}

const gridCls = "grid grid-cols-2 gap-3 min-[540px]:grid-cols-3 md:grid-cols-4";

export function ProductStep({
  products,
  frequentIds,
  selectedId,
  onPick,
}: {
  products: WizardProduct[];
  frequentIds: string[];
  selectedId: string;
  onPick: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query);
  const results = useMemo(() => searchProducts(products, q), [products, q]);
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const frequent = frequentIds.map((id) => byId.get(id)).filter((p): p is WizardProduct => !!p);
  const searching = q.trim().length > 0;
  const frequentSet = new Set(frequent.map((p) => p.id));

  return (
    <div className="grid gap-6">
      <SearchBar
        value={query}
        onChange={setQuery}
        placeholder="Buscar producto por nombre o código"
        aria-label="Buscar producto"
        onKeyDown={(e) => {
          if (e.key === "Enter" && results[0]) {
            e.preventDefault();
            e.currentTarget.blur();
            onPick(results[0].id);
          }
        }}
      />
      <div role="region" aria-label="Opciones de producto" tabIndex={0} className="grid max-h-[min(34rem,calc(100dvh-26rem))] min-h-40 content-start gap-5 overflow-y-auto overscroll-contain p-1">
      {searching ? (
        results.length === 0 ? (
          <EmptyState icon={<PackageSearch />} title="Sin resultados">
            Prueba con otro nombre o con el código. Si el producto no existe, pide al administrador que lo agregue.
          </EmptyState>
        ) : (
          <ul className={gridCls}>
            {results.map((p) => (
              <ProductCard key={p.id} product={p} selected={p.id === selectedId} onPick={() => onPick(p.id)} />
            ))}
          </ul>
        )
      ) : (
        <>
          {frequent.length > 0 && (
            <section>
              <h2 className={ui.label}>Tus frecuentes</h2>
              <ul className={gridCls}>
                {frequent.map((p) => (
                  <ProductCard key={p.id} product={p} selected={p.id === selectedId} onPick={() => onPick(p.id)} />
                ))}
              </ul>
            </section>
          )}
          <section>
            <h2 className={ui.label}>{frequent.length ? "Otros productos (A–Z)" : "Productos (A–Z)"}</h2>
            <ul className={gridCls}>
              {products.filter((p) => !frequentSet.has(p.id)).map((p) => (
                <ProductCard key={p.id} product={p} selected={p.id === selectedId} onPick={() => onPick(p.id)} />
              ))}
            </ul>
          </section>
        </>
      )}
      </div>
    </div>
  );
}

// ───────────────────────── Paso 3: proveedor ─────────────────────────

function SupplierRow({ supplier, selected, onPick }: { supplier: WizardSupplier; selected: boolean; onPick: () => void }) {
  return (
    <li>
      <button
        type="button"
        role="radio"
        aria-checked={selected}
        onClick={onPick}
        className={cn("pressable flex min-h-16 w-full items-center gap-4 rounded-2xl px-4 py-3 text-left sm:px-5", selected ? ui.selected : ui.raised)}
      >
        <RadioDot on={selected} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[17px] font-semibold">{supplier.name}</span>
          <span className="text-sm text-ink-3 tabular-nums">Proveedor {supplier.code}</span>
        </span>
      </button>
    </li>
  );
}

export function SupplierStep({
  product,
  suppliers,
  relatedIds,
  selectedId,
  onPick,
}: {
  product: WizardProduct;
  suppliers: WizardSupplier[];
  relatedIds: string[];
  selectedId: string;
  onPick: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query);
  const byId = useMemo(() => new Map(suppliers.map((s) => [s.id, s])), [suppliers]);

  const related = useMemo(() => relatedIds.map((id) => byId.get(id)).filter((s): s is WizardSupplier => !!s), [relatedIds, byId]);
  // Proveedor ya elegido que no ha surtido este producto (p. ej. "otro producto de esta factura").
  const chosen = selectedId && !relatedIds.includes(selectedId) ? byId.get(selectedId) : undefined;

  const results = useMemo(() => {
    const nq = normalize(q.trim());
    if (!nq) return suppliers;
    const exact = suppliers.filter((s) => s.code.toLowerCase() === nq);
    return [...exact, ...suppliers.filter((s) => s.code.toLowerCase() !== nq && normalize(`${s.name} ${s.code}`).includes(nq))];
  }, [suppliers, q]);
  const searching = q.trim().length > 0;
  const relatedSet = new Set([...related.map((s) => s.id), ...(chosen ? [chosen.id] : [])]);

  const list = (items: WizardSupplier[], label: string) => (
    <ul role="radiogroup" aria-label={label} className="grid gap-2.5">
      {items.map((s) => (
        <SupplierRow key={s.id} supplier={s} selected={s.id === selectedId} onPick={() => onPick(s.id)} />
      ))}
    </ul>
  );

  return (
    <div className="grid gap-6">
      <ProductBanner product={product} />
      <SearchBar
        value={query}
        onChange={setQuery}
        placeholder="Nombre comercial o código del proveedor"
        aria-label="Buscar proveedor"
        onKeyDown={(e) => {
          if (e.key === "Enter" && searching && results[0]) {
            e.preventDefault();
            e.currentTarget.blur();
            onPick(results[0].id);
          }
        }}
      />
      <div role="region" aria-label="Opciones de proveedor" tabIndex={0} className="grid max-h-[min(34rem,calc(100dvh-32rem))] min-h-40 content-start gap-5 overflow-y-auto overscroll-contain p-1">
      {searching ? (
        results.length === 0 ? (
          <EmptyState icon={<Truck />} title="Sin resultados">
            Prueba con otro nombre comercial o código. Si el proveedor no existe, pide al administrador que lo agregue.
          </EmptyState>
        ) : (
          list(results, "Proveedores")
        )
      ) : (
        <>
          {chosen && (
            <section>
              <h2 className={ui.label}>Proveedor de este documento</h2>
              {list([chosen], "Proveedor de este documento")}
            </section>
          )}
          {related.length > 0 && (
            <section>
              <h2 className={ui.label}>Más usados para este producto</h2>
              {list(related, "Proveedores de este producto")}
            </section>
          )}
          <section>
            <h2 className={ui.label}>{relatedSet.size ? "Otros proveedores (A–Z)" : "Proveedores (A–Z)"}</h2>
            {list(
              suppliers.filter((s) => !relatedSet.has(s.id)),
              "Todos los proveedores",
            )}
          </section>
        </>
      )}
      </div>
    </div>
  );
}

// ───────────────────────── Paso 4: cantidad y precio ─────────────────────────

type NumField = "quantity" | "unitPrice";

export function QuantityStep({
  product,
  unit,
  quantity,
  unitPrice,
  lastPrice,
  onUnit,
  onQuantity,
  onUnitPrice,
  onDone,
}: {
  product: WizardProduct;
  unit: UnitKey | "";
  quantity: string;
  unitPrice: string;
  lastPrice: string | null;
  onUnit: (u: UnitKey) => void;
  onQuantity: (v: string) => void;
  onUnitPrice: (v: string) => void;
  onDone: () => void;
}) {
  const [active, setActive] = useState<NumField>("quantity");
  const qtyRef = useRef<HTMLInputElement>(null);
  const priceRef = useRef<HTMLInputElement>(null);
  const total = computeTotal(quantity || "0", unitPrice || "0");
  const validation = entryNumbersSchema.safeParse({ unit, quantity, unitPrice });
  const fieldError = (field: NumField) => unit && (field === "quantity" ? quantity : unitPrice) && !validation.success
    ? validation.error.issues.find((i) => i.path[0] === field)?.message
    : undefined;

  const set = (f: NumField, v: string) => (f === "quantity" ? onQuantity(v) : onUnitPrice(v));
  const value = (f: NumField) => (f === "quantity" ? quantity : unitPrice);
  const maxDec = (f: NumField) => (f === "quantity" ? quantityDecimals(unit) : 2);
  const focus = (f: NumField) => {
    setActive(f);
    (f === "quantity" ? qtyRef : priceRef).current?.focus({ preventScroll: true });
  };
  const next = () => (active === "quantity" ? focus("unitPrice") : onDone());

  /** Teclado físico (computadora): solo números y un punto. */
  const sanitize = (f: NumField, raw: string) => {
    const s = raw.replace(/,/g, ".").replace(/[^\d.]/g, "");
    const [i, ...d] = s.split(".");
    const dec = d.join("").slice(0, maxDec(f));
    return d.length && maxDec(f) > 0 ? `${i.slice(0, 9)}.${dec}` : i.slice(0, 9);
  };

  /** Renglón de la lista agrupada: etiqueta a la izquierda, valor grande a la derecha. Tocar = editar. */
  const numRow = (f: NumField, ref: typeof qtyRef, label: string, extra?: ReactNode, prefix?: string) => (
    <label
      className={cn(
        "relative flex min-h-16 flex-1 cursor-text items-center gap-3 px-4 transition-colors",
        active === f ? "bg-brand-50" : "hover:bg-ink/[0.02]",
      )}
    >
      {/* Marca del campo activo (a dónde escribe el teclado) */}
      <span aria-hidden className={cn("absolute inset-y-2 left-0 w-1 rounded-r-full", active === f ? "bg-brand-500" : "bg-transparent")} />
      <span className="grid shrink-0 gap-1">
        <span className={cn("text-[15px] font-semibold", active === f ? "text-brand-800" : "text-ink-2")}>{label}</span>
        {extra}
      </span>
      <span className="flex min-w-0 flex-1 items-baseline justify-end gap-1">
        {prefix && <span className="text-xl text-ink-3">{prefix}</span>}
        <input
          ref={ref}
          // Sin teclado del sistema: escribe el teclado de la pantalla (o el físico en computadora).
          inputMode="none"
          autoComplete="off"
          aria-label={label}
          aria-invalid={!!fieldError(f)}
          aria-describedby={fieldError(f) ? `entry-${f}-error` : undefined}
          value={value(f)}
          placeholder="0"
          onFocus={() => setActive(f)}
          onChange={(e) => set(f, sanitize(f, e.target.value))}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              next();
            }
          }}
          className="num-display w-full min-w-0 bg-transparent text-right text-[30px] font-semibold caret-brand-500 placeholder:text-ink-3/50 focus:outline-none"
        />
      </span>
    </label>
  );

  return (
    <div className="grid gap-5">
      <ProductBanner product={product} />

      <section>
        <span id="unit-h" className={ui.label}>
          Unidad de medida
        </span>
        <div role="radiogroup" aria-labelledby="unit-h" className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
          {UNIT_KEYS.map((u) => (
            <button
              key={u}
              type="button"
              role="radio"
              aria-checked={unit === u}
              onClick={() => {
                onUnit(u);
                focus("quantity");
              }}
              className={cn("pressable relative flex h-[3.75rem] flex-col items-center justify-center rounded-2xl", unit === u ? ui.selected : ui.raised)}
            >
              <span className={cn("text-[22px] leading-none font-bold", unit === u && "text-brand-700")}>{UNITS[u].short}</span>
              <span className="mt-1 text-[13px] text-ink-3">{UNITS[u].label}</span>
              {unit === u && (
                <span className="absolute top-1.5 right-1.5 scale-75">
                  <RadioDot on />
                </span>
              )}
            </button>
          ))}
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Captura: como un ticket — cantidad × precio = total */}
        <section aria-label="Cantidad y precio" className={cn(ui.group, "flex flex-col divide-y divide-line")}>
          {numRow("quantity", qtyRef, unit ? `Cantidad (${UNITS[unit].label.toLowerCase()}s)` : "Cantidad")}
          {fieldError("quantity") && <p id="entry-quantity-error" role="alert" className="px-4 py-2 text-[13px] text-red-700">{fieldError("quantity")}</p>}
          {numRow(
            "unitPrice",
            priceRef,
            "Precio unitario",
            lastPrice && lastPrice !== unitPrice ? (
              <button
                type="button"
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => onUnitPrice(lastPrice)}
                aria-label={`Usar el último precio con este proveedor: ${formatMoney(Number(lastPrice))}`}
                className="pressable inline-flex h-11 items-center gap-1 self-start rounded-full bg-surface px-3 text-[13px] whitespace-nowrap text-ink-2 ring-1 ring-ink/15"
              >
                Último {formatMoney(Number(lastPrice))} · <span className="font-semibold text-brand-700">Usar</span>
              </button>
            ) : undefined,
            "$",
          )}
          {fieldError("unitPrice") && <p id="entry-unitPrice-error" role="alert" className="px-4 py-2 text-[13px] text-red-700">{fieldError("unitPrice")}</p>}
          <div className="flex min-h-16 flex-1 items-center justify-between gap-3 bg-canvas px-4" aria-live="polite">
            <span className="text-[15px] font-semibold text-ink-2">Total</span>
            <span className="num-display text-[30px] font-bold">{formatMoney(total)}</span>
          </div>
        </section>

        <section aria-label="Teclado" className={cn(ui.group, "bg-[hsl(240_6%_95%)] p-2")}>
          <NumericKeypad
            allowDecimal={maxDec(active) > 0}
            onKey={(k) => set(active, applyKey(value(active), k, maxDec(active)))}
            onBackspace={() => set(active, value(active).slice(0, -1))}
            onNext={next}
            nextLabel={active === "quantity" ? "Precio" : "Listo"}
          />
        </section>
      </div>
    </div>
  );
}

// ───────────────────────── Paso 5: calidad ─────────────────────────

/** Un punto de revisión: Sí / No grandes (no una casilla: así "sin responder" ≠ "no cumple"). */
function CheckRow({ label, value, onAnswer }: { label: string; value: boolean | null; onAnswer: (ok: boolean) => void }) {
  const choice = (ok: boolean) => {
    const on = value === ok;
    return (
      <button
        type="button"
        role="radio"
        aria-checked={on}
        onClick={() => onAnswer(ok)}
        className={cn(
          "pressable inline-flex h-11 w-[4.5rem] items-center justify-center gap-1.5 rounded-[10px] text-[15px] font-semibold transition-colors [&_svg]:size-[18px]",
          on ? (ok ? "bg-brand-500 text-white shadow-sm" : "bg-red-600 text-white shadow-sm") : "text-ink-2 hover:bg-surface/70",
        )}
      >
        {ok ? <Check strokeWidth={3} /> : <X strokeWidth={3} />}
        {ok ? "Sí" : "No"}
      </button>
    );
  };
  return (
    <div className={cn("flex min-h-14 items-center gap-3 px-4 py-1.5", value === false && "bg-red-50/70")}>
      <span className="min-w-0 flex-1 text-[17px]">{label}</span>
      <div role="radiogroup" aria-label={label} className="flex shrink-0 gap-1 rounded-xl bg-ink/[0.06] p-1">
        {choice(true)}
        {choice(false)}
      </div>
    </div>
  );
}

export function QualityStep({
  product,
  checks,
  onAnswer,
  onAllOk,
  observations,
  onObservations,
}: {
  product: WizardProduct;
  checks: Record<CheckKey, boolean | null>;
  onAnswer: (k: CheckKey, ok: boolean) => void;
  onAllOk: () => void;
  observations: string;
  onObservations: (v: string) => void;
}) {
  const group = (g: "transport" | "product", title: string, icon: ReactNode) => (
    <section>
      <h2 className={cn(ui.label, "flex items-center gap-2 [&_svg]:size-[18px]")}>
        {icon} {title}
      </h2>
      <div className={cn(ui.group, "divide-y divide-line")}>
        {CHECK_KEYS.filter((k) => CHECKS[k].group === g).map((k) => (
          <CheckRow key={k} label={CHECKS[k].label} value={checks[k]} onAnswer={(ok) => onAnswer(k, ok)} />
        ))}
      </div>
    </section>
  );
  const failed = CHECK_KEYS.filter((k) => checks[k] === false);

  return (
    <div className="grid gap-5">
      <ProductBanner product={product} />
      {/* Lo más común: todo bien en un toque. */}
      <button
        type="button"
        onClick={onAllOk}
        className="pressable flex h-14 items-center justify-center gap-3 rounded-2xl bg-brand-500 text-xl font-semibold text-white shadow-[0_6px_16px_-8px_var(--color-brand-600)] hover:bg-brand-600 active:bg-brand-700"
      >
        <CircleCheckBig className="size-7" /> Todo está correcto
      </button>
      <div className="grid gap-5 lg:grid-cols-2">
        {group("transport", "Transporte", <Truck />)}
        {group("product", "Condición del producto", <ClipboardCheck />)}
      </div>
      {failed.length > 0 && (
        <div className="grid gap-3 rounded-2xl bg-red-50 p-4 ring-1 ring-red-200 sm:p-5">
          <p className="flex items-start gap-2.5 font-medium text-red-800">
            <TriangleAlert className="mt-0.5 size-5 shrink-0" />
            No conforme: {failed.map((k) => `${CHECKS[k].group === "transport" ? "transporte" : "producto"} – ${CHECKS[k].label.toLowerCase()}`).join(", ")}.
          </p>
          <label className="grid gap-1.5">
            <span className="text-[15px] font-medium text-red-900">¿Qué no cumplió? (obligatorio)</span>
            <Textarea
              value={observations}
              onChange={(e) => onObservations(e.target.value)}
              maxLength={1000}
              placeholder="Ej. caja con humedad, temperatura 12 °C…"
              className="min-h-24"
            />
          </label>
        </div>
      )}
    </div>
  );
}

// ───────────────────────── Paso 6: resumen ─────────────────────────

/** Lista agrupada (iPadOS) de solo lectura. */
export function SummaryGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className={ui.label}>{title}</h2>
      <dl className={cn(ui.group, "divide-y divide-line")}>{children}</dl>
    </section>
  );
}

export function SummaryRow({ icon, label, children, strong }: { icon: ReactNode; label: string; children: ReactNode; strong?: boolean }) {
  return (
    <div className="flex min-h-12 items-center gap-3 px-4 py-2.5">
      <span className="text-ink-3 [&_svg]:size-5">{icon}</span>
      <dt className="shrink-0 text-[15px] text-ink-2">{label}</dt>
      <dd className={cn("min-w-0 flex-1 text-right break-words", strong ? "text-xl font-bold" : "text-[17px] font-semibold")}>{children}</dd>
    </div>
  );
}
