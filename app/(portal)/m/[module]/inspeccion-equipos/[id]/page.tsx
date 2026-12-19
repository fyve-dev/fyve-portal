import { Ban, Check, TriangleAlert, X } from "lucide-react";
import { notFound } from "next/navigation";
import { requireModule } from "@/lib/dal";
import { dateToISO } from "@/lib/entries";
import { compliance, EQUIPMENT_SLUG, formatEquipmentFolio } from "@/lib/equipment";
import { moduleHasForm } from "@/lib/forms/registry";
import { FREQUENCIES } from "@/lib/frequency";
import { prisma } from "@/lib/prisma";
import { longDate } from "@/lib/temperatures";
import { formatDateTime } from "@/lib/utils";
import { VoidEquipmentLogButton } from "@/components/equipment/void-equipment-log";
import { Badge, Card, PageHeader } from "@/components/ui/card";

export const metadata = { title: "Registro de inspección de equipos" };

export default async function EquipmentLogPage({ params }: PageProps<"/m/[module]/inspeccion-equipos/[id]">) {
  const { module: slug, id } = await params;
  const { module: mod, user } = await requireModule(slug);
  if (!moduleHasForm(mod.number, EQUIPMENT_SLUG)) notFound();

  const [log, history] = await Promise.all([
    prisma.equipmentLog.findUnique({
      where: { id },
      include: { rows: { orderBy: { position: "asc" } }, recordedBy: { select: { name: true } }, voidedBy: { select: { name: true } } },
    }),
    prisma.auditLog.findMany({
      where: { entity: "EquipmentLog", entityId: id },
      orderBy: { at: "asc" },
      include: { user: { select: { name: true } } },
    }),
  ]);
  if (!log) notFound();

  const folio = formatEquipmentFolio(log.folio);
  const failures = log.rows.filter((r) => !r.ok);
  const half = Math.ceil(log.rows.length / 2);

  return (
    <>
      <PageHeader
        backHref={`/m/${mod.slug}/${EQUIPMENT_SLUG}`}
        backLabel="Inspección de equipos"
        eyebrow={folio}
        title={longDate(dateToISO(log.date), true)}
        actions={user.isAdmin && !log.voidedAt && <VoidEquipmentLogButton logId={log.id} label={folio} />}
      />

      <div className="grid grid-cols-1 gap-5">
        {log.voidedAt && (
          <div className="flex items-start gap-3 rounded-2xl bg-ink/[0.05] p-4 ring-1 ring-line sm:p-5">
            <Ban className="mt-0.5 size-5 shrink-0 text-ink-2" />
            <p className="min-w-0 break-words">
              <strong>Anulado</strong> por {log.voidedBy?.name ?? "—"} · {formatDateTime(log.voidedAt)}
              <br />
              Motivo: {log.voidReason}
            </p>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <Card className="p-4 sm:p-5">
            <div className="text-[15px] text-ink-3">Cumplimiento</div>
            <div className="mt-1 text-lg font-semibold tabular-nums">{compliance(log.rows.map((r) => r.ok))}%</div>
            <div className="text-[13px] text-ink-3 tabular-nums">
              {log.rows.length - failures.length} de {log.rows.length} equipos revisados funcionan bien
            </div>
          </Card>
          <Card className="p-4 sm:p-5">
            <div className="text-[15px] text-ink-3">Revisó</div>
            <div className="mt-1 text-lg font-semibold">{log.recordedBy.name}</div>
            <div className="text-[13px] text-ink-3">{formatDateTime(log.createdAt)}</div>
          </Card>
        </div>

        {failures.length > 0 && (
          <section>
            <h2 className="mb-3 text-lg">Fallas y acciones ({failures.length})</h2>
            <ul className="grid gap-3 md:grid-cols-2">
              {failures.map((r) => (
                <li key={r.id} className="min-w-0 rounded-2xl bg-red-50 p-4 text-red-900 ring-1 ring-red-200 sm:p-5">
                  <p className="flex items-start gap-2 font-semibold">
                    <TriangleAlert className="mt-0.5 size-5 shrink-0" />
                    {r.itemName}
                  </p>
                  <dl className="mt-2 grid gap-1 text-[15px] break-words">
                    <div className="min-w-0">
                      <dt className="inline font-medium">Qué pasó: </dt>
                      <dd className="inline">{r.observation}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="inline font-medium">Acción: </dt>
                      <dd className="inline">{r.correctiveAction}</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h2 className="mb-3 text-lg">Equipos revisados</h2>
          <div className="grid gap-3 md:grid-cols-2 md:items-start md:gap-4">
            {[log.rows.slice(0, half), log.rows.slice(half)].map(
              (rows, n) =>
                rows.length > 0 && (
                  <Card key={n} className="overflow-hidden">
                    <ul className="divide-y divide-line">
                      {rows.map((r) => (
                        <li key={r.id} className="flex min-h-12 items-center gap-3 px-4 py-2 sm:px-5">
                          <span
                            role="img"
                            aria-label={r.ok ? "Funciona bien" : "Con falla"}
                            className={`grid size-7 shrink-0 place-items-center rounded-lg text-white ${r.ok ? "bg-brand-500" : "bg-red-600"}`}
                          >
                            {r.ok ? <Check className="size-4" strokeWidth={3} /> : <X className="size-4" strokeWidth={3} />}
                          </span>
                          <span className="min-w-0 flex-1 leading-tight break-words">{r.itemName}</span>
                          {r.frequency !== "DIARIO" && <Badge tone="blue">{FREQUENCIES[r.frequency].label}</Badge>}
                        </li>
                      ))}
                    </ul>
                  </Card>
                ),
            )}
          </div>
        </section>

        <Card className="p-4 sm:p-5">
          <h2 className="mb-3 text-lg">Historial</h2>
          <ul className="grid gap-2 text-[15px] break-words">
            {history.map((h) => (
              <li key={h.id} className="min-w-0 text-ink-2">
                <span className="text-ink-3">{formatDateTime(h.at)}</span> · {h.user?.name ?? "Sistema"}: {h.summary}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
