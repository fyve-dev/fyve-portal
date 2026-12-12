import { Ban, Check, TriangleAlert, X } from "lucide-react";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { requireModule } from "@/lib/dal";
import { CHECK_KEYS, CHECKS, dateToISO, describeLot, DOC_TYPES, formatFolio, formatISODate, formatMoney, formatQtyUnit, LINES } from "@/lib/entries";
import { moduleHasForm } from "@/lib/forms/registry";
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/utils";
import { Badge, Card, PageHeader } from "@/components/ui/card";
import { VoidEntryButton } from "@/components/entries/void-entry";

export const metadata = { title: "Entrada" };

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-13 items-center justify-between gap-4 px-4 py-2.5 sm:px-5">
      <dt className="text-[15px] text-ink-2">{label}</dt>
      <dd className="text-right font-medium break-words">{children}</dd>
    </div>
  );
}

export default async function EntryPage({ params }: PageProps<"/m/[module]/entradas/[id]">) {
  const { module: slug, id } = await params;
  const { module: mod, user } = await requireModule(slug);
  if (!moduleHasForm(mod.number, "entradas")) notFound();

  const e = await prisma.stockEntry.findUnique({
    where: { id },
    include: { receivedBy: { select: { name: true } }, voidedBy: { select: { name: true } } },
  });
  if (!e) notFound();

  const history = await prisma.auditLog.findMany({
    where: { entity: "StockEntry", entityId: e.id },
    orderBy: { at: "asc" },
    include: { user: { select: { name: true } } },
  });

  const folio = formatFolio(e.formatCode, e.folio, e.conforming);
  const date = dateToISO(e.date);

  return (
    <>
      <PageHeader
        backHref={`/m/${mod.slug}/entradas`}
        backLabel="Entradas"
        eyebrow={`${folio} · ${LINES[e.line].label} (${LINES[e.line].place})`}
        title={e.productName}
        actions={user.isAdmin && !e.voidedAt && <VoidEntryButton entryId={e.id} label={folio} />}
      />

      <div className="grid gap-5">
        {e.voidedAt && (
          <div className="flex items-start gap-3 rounded-2xl bg-ink/[0.05] p-4 ring-1 ring-line sm:p-5">
            <Ban className="mt-0.5 size-5 shrink-0 text-ink-2" />
            <p>
              <strong>Anulada</strong> por {e.voidedBy?.name ?? "—"} · {formatDateTime(e.voidedAt)}
              <br />
              Motivo: {e.voidReason}
            </p>
          </div>
        )}
        {!e.conforming && (
          <div className="flex items-start gap-3 rounded-2xl bg-red-50 p-4 text-red-800 ring-1 ring-red-200 sm:p-5">
            <TriangleAlert className="mt-0.5 size-5 shrink-0" />
            <p>
              <strong>No conforme.</strong> {e.observations}
            </p>
          </div>
        )}

        <div className="grid gap-5 md:grid-cols-2">
          <Card className="overflow-hidden">
            <dl className="divide-y divide-line">
              <Row label="Fecha de entrada">{formatISODate(date, { day: "numeric", month: "long", year: "numeric" })}</Row>
              <Row label="Documento">
                {DOC_TYPES[e.docType]} {e.docNumber}
              </Row>
              <Row label="Producto">
                {e.productName} <span className="text-ink-3">({e.productCode})</span>
              </Row>
              <Row label="Proveedor">
                {e.supplierName} <span className="text-ink-3">({e.supplierCode})</span>
              </Row>
              <Row label="Lote interno">
                <span className="num-display text-xl font-bold">{e.lot}</span>
                {describeLot(e.lot) && <span className="block text-[13px] font-normal text-ink-3 tabular-nums">{describeLot(e.lot)}</span>}
              </Row>
            </dl>
          </Card>
          <Card className="overflow-hidden">
            <dl className="divide-y divide-line">
              <Row label="Cantidad">
                {formatQtyUnit(e.quantity.toString(), e.unit)}
              </Row>
              <Row label="Precio unitario">{formatMoney(Number(e.unitPrice))}</Row>
              <Row label="Total">
                <span className="text-xl font-bold tabular-nums">{formatMoney(Number(e.total))}</span>
              </Row>
              <Row label="Recibió">{e.receivedBy.name}</Row>
              <Row label="Capturada">{formatDateTime(e.createdAt)}</Row>
            </dl>
          </Card>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          {(["transport", "product"] as const).map((g) => (
            <Card key={g} className="p-4 sm:p-5">
              <h2 className="mb-3 text-lg">{g === "transport" ? "Transporte" : "Condición del producto"}</h2>
              <ul className="grid gap-2">
                {CHECK_KEYS.filter((k) => CHECKS[k].group === g).map((k) => (
                  <li key={k} className="flex items-center gap-3">
                    {e[k] ? (
                      <span className="grid size-7 place-items-center rounded-lg bg-brand-500 text-white">
                        <Check className="size-4" strokeWidth={3} />
                      </span>
                    ) : (
                      <span className="grid size-7 place-items-center rounded-lg bg-red-600 text-white">
                        <X className="size-4" strokeWidth={3} />
                      </span>
                    )}
                    <span>{CHECKS[k].label}</span>
                    {!e[k] && <Badge tone="red">No cumple</Badge>}
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>

        <Card className="p-4 sm:p-5">
          <h2 className="mb-3 text-lg">Historial</h2>
          <ul className="grid gap-2 text-[15px]">
            {history.map((h) => (
              <li key={h.id} className="text-ink-2">
                <span className="text-ink-3">{formatDateTime(h.at)}</span> · {h.user?.name ?? "Sistema"}: {h.summary}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
