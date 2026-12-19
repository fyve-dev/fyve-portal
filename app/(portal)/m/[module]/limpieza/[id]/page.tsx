import { Ban, Check, TriangleAlert, X } from "lucide-react";
import { notFound } from "next/navigation";
import { CLEANING_SLUG, DEPARTMENTS, formatCleaningFolio, FREQUENCIES, groupByArea } from "@/lib/cleaning";
import { requireModule } from "@/lib/dal";
import { dateToISO } from "@/lib/entries";
import { moduleHasForm } from "@/lib/forms/registry";
import { prisma } from "@/lib/prisma";
import { initials, longDate } from "@/lib/temperatures";
import { formatDateTime } from "@/lib/utils";
import { VoidCleaningLogButton } from "@/components/cleaning/void-cleaning-log";
import { Badge, Card, PageHeader } from "@/components/ui/card";

export const metadata = { title: "Registro de limpieza" };

export default async function CleaningLogPage({ params }: PageProps<"/m/[module]/limpieza/[id]">) {
  const { module: slug, id } = await params;
  const { module: mod, user } = await requireModule(slug);
  if (!moduleHasForm(mod.number, CLEANING_SLUG)) notFound();

  const [log, history] = await Promise.all([
    prisma.cleaningLog.findUnique({
      where: { id },
      include: {
        rows: { orderBy: { position: "asc" } },
        workers: { orderBy: { workerName: "asc" } },
        recordedBy: { select: { name: true } },
        voidedBy: { select: { name: true } },
      },
    }),
    prisma.auditLog.findMany({
      where: { entity: "CleaningLog", entityId: id },
      orderBy: { at: "asc" },
      include: { user: { select: { name: true } } },
    }),
  ]);
  if (!log) notFound();

  const folio = formatCleaningFolio(log.formatCode, log.folio);
  const notDone = log.rows.filter((r) => !r.done);

  return (
    <>
      <PageHeader
        backHref={`/m/${mod.slug}/${CLEANING_SLUG}`}
        backLabel="Limpieza"
        eyebrow={`${folio} · ${longDate(dateToISO(log.date), true)}`}
        title={`Limpieza de ${DEPARTMENTS[log.department].label}`}
        actions={user.isAdmin && !log.voidedAt && <VoidCleaningLogButton logId={log.id} label={folio} />}
      />

      <div className="grid grid-cols-1 gap-5">
        {log.voidedAt && (
          <div className="flex items-start gap-3 rounded-2xl bg-ink/[0.05] p-4 ring-1 ring-line sm:p-5">
            <Ban className="mt-0.5 size-5 shrink-0 text-ink-2" />
            <p>
              <strong>Anulado</strong> por {log.voidedBy?.name ?? "—"} · {formatDateTime(log.voidedAt)}
              <br />
              Motivo: {log.voidReason}
            </p>
          </div>
        )}

        <div className="grid gap-3 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <Card className="p-4 sm:p-5">
            <div className="text-[15px] text-ink-3">Limpió</div>
            {log.workers.length === 0 ? (
              <p className="mt-1 text-lg font-semibold">Nadie: no se realizó</p>
            ) : (
              <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
                {log.workers.map((w) => (
                  <li key={w.id} className="flex items-center gap-2 text-[17px] font-semibold">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-50 text-[13px] font-bold text-brand-700">{initials(w.workerName)}</span>
                    {w.workerName}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="p-4 sm:p-5">
            <div className="text-[15px] text-ink-3">Registró</div>
            <div className="mt-1 text-lg font-semibold">{log.recordedBy.name}</div>
            <div className="text-[13px] text-ink-3">{formatDateTime(log.createdAt)}</div>
          </Card>
        </div>

        {notDone.length > 0 && (
          <section>
            <h2 className="mb-3 text-lg">Sin realizar y acciones ({notDone.length})</h2>
            <ul className="grid gap-3 md:grid-cols-2">
              {notDone.map((r) => (
                <li key={r.id} className="rounded-2xl bg-red-50 p-4 text-red-900 ring-1 ring-red-200 sm:p-5">
                  <p className="flex items-start gap-2 font-semibold">
                    <TriangleAlert className="mt-0.5 size-5 shrink-0" />
                    {r.itemName} ({r.areaName})
                  </p>
                  <dl className="mt-2 grid gap-1 text-[15px] break-words">
                    <div>
                      <dt className="inline font-medium">Qué pasó: </dt>
                      <dd className="inline">{r.observation}</dd>
                    </div>
                    <div>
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
          <h2 className="mb-3 text-lg">Actividades</h2>
          <div className="gap-4 md:columns-2">
            {groupByArea(log.department, log.rows).map(({ area, rows }) => (
              <Card key={area.key} className="mb-4 break-inside-avoid overflow-hidden">
                <h3 className="border-b border-line bg-canvas/60 px-4 py-2.5 text-[15px] font-semibold sm:px-5">{rows[0].areaName}</h3>
                <ul className="divide-y divide-line">
                  {rows.map((r) => (
                    <li key={r.id} className="flex min-h-12 items-center gap-3 px-4 py-2 sm:px-5">
                      <span
                        role="img"
                        aria-label={r.done ? "Realizado" : "No realizado"}
                        className={`grid size-7 shrink-0 place-items-center rounded-lg text-white ${r.done ? "bg-brand-500" : "bg-red-600"}`}
                      >
                        {r.done ? <Check className="size-4" strokeWidth={3} /> : <X className="size-4" strokeWidth={3} />}
                      </span>
                      <span className="min-w-0 flex-1 leading-tight">{r.itemName}</span>
                      {r.frequency !== "DIARIO" && <Badge tone="blue">{FREQUENCIES[r.frequency].label}</Badge>}
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        </section>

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
