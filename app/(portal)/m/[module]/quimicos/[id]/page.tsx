import { Ban, CalendarClock, ClipboardPen, Droplets, FlaskConical, MapPin, MessageSquareText, Scale, User } from "lucide-react";
import { notFound } from "next/navigation";
import { CHEM_SLUG, dayOf, formatAmount, formatChemFolio, MOVEMENT_TYPES, timeLabel } from "@/lib/chemicals";
import { loadBalances } from "@/lib/chemicals-data";
import { requireModule } from "@/lib/dal";
import { moduleHasForm } from "@/lib/forms/registry";
import { longDate } from "@/lib/hygiene";
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/utils";
import { VoidMovementButton } from "@/components/chemicals/void-movement";
import { SummaryGroup, SummaryRow } from "@/components/entries/entry-steps";
import { Card, PageHeader } from "@/components/ui/card";

export const metadata = { title: "Movimiento de químico" };

export default async function MovementPage({ params }: PageProps<"/m/[module]/quimicos/[id]">) {
  const { module: slug, id } = await params;
  const { module: mod, user } = await requireModule(slug);
  if (!moduleHasForm(mod.number, CHEM_SLUG)) notFound();

  const m = await prisma.chemicalMovement.findUnique({
    where: { id },
    include: { recordedBy: { select: { name: true } }, voidedBy: { select: { name: true } } },
  });
  if (!m) notFound();
  const [history, balances] = await Promise.all([
    prisma.auditLog.findMany({
      where: { entity: "ChemicalMovement", entityId: m.id },
      orderBy: { at: "asc" },
      include: { user: { select: { name: true } } },
    }),
    loadBalances(),
  ]);

  const folio = formatChemFolio(m.folio);
  const after = balances.after.get(m.id);

  return (
    <>
      <PageHeader
        backHref={`/m/${mod.slug}/${CHEM_SLUG}?view=log`}
        backLabel="Movimientos"
        eyebrow={folio}
        title={`${MOVEMENT_TYPES[m.type].label} de ${m.chemicalName}`}
        actions={user.isAdmin && !m.voidedAt && <VoidMovementButton movementId={m.id} label={folio} />}
      />
      <div className="grid gap-5">
        {m.voidedAt && (
          <div className="flex items-start gap-3 rounded-2xl bg-ink/[0.05] p-4 ring-1 ring-line sm:p-5">
            <Ban className="mt-0.5 size-5 shrink-0 text-ink-2" />
            <p>
              <strong>Anulado</strong> por {m.voidedBy?.name ?? "—"} · {formatDateTime(m.voidedAt)}
              <br />
              Motivo: {m.voidReason}
            </p>
          </div>
        )}
        <div className="grid gap-5 lg:grid-cols-2">
          <SummaryGroup title="Movimiento">
            <SummaryRow icon={<FlaskConical />} label="Químico">
              {m.chemicalName}
            </SummaryRow>
            {m.type === "AJUSTE" && (
              <SummaryRow icon={<Scale />} label="Decía el sistema">
                {formatAmount(m.systemQuantity ?? 0, m.measure)}
              </SummaryRow>
            )}
            <SummaryRow icon={<Droplets />} label={m.type === "AJUSTE" ? "Cantidad contada" : "Cantidad"} strong>
              {formatAmount(m.quantity, m.measure)}
            </SummaryRow>
            {after !== undefined && m.type !== "AJUSTE" && (
              <SummaryRow icon={<Scale />} label="Quedaron">
                {formatAmount(after, m.measure)}
              </SummaryRow>
            )}
          </SummaryGroup>
          <SummaryGroup title="Quién y cuándo">
            <SummaryRow icon={<CalendarClock />} label="Fecha y hora">
              {longDate(dayOf(m.occurredAt), true)}, {timeLabel(m.occurredAt)}
            </SummaryRow>
            {m.workerName && (
              <SummaryRow icon={<User />} label="Lo hizo">
                {m.workerName}
              </SummaryRow>
            )}
            {m.areaName && (
              <SummaryRow icon={<MapPin />} label="Área de uso">
                {m.areaName}
              </SummaryRow>
            )}
            <SummaryRow icon={<ClipboardPen />} label="Registró">
              {m.recordedBy.name}
            </SummaryRow>
          </SummaryGroup>
        </div>
        {m.observations && (
          <Card className="flex items-start gap-3 p-4 sm:p-5">
            <MessageSquareText className="mt-0.5 size-5 shrink-0 text-ink-3" />
            <p className="min-w-0 break-words">
              <span className="block text-[15px] text-ink-3">{m.type === "AJUSTE" ? "Motivo" : "Observaciones"}</span>
              {m.observations}
            </p>
          </Card>
        )}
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
