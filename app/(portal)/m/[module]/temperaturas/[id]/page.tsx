import { Ban, PowerOff, TriangleAlert } from "lucide-react";
import { notFound } from "next/navigation";
import { requireModule } from "@/lib/dal";
import { dateToISO } from "@/lib/entries";
import { moduleHasForm } from "@/lib/forms/registry";
import { COLD_UNITS, formatTemp, formatTempFolio, isSlot, longDate, rangeLabel, SLOTS, TEMP_SLUG } from "@/lib/temperatures";
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/utils";
import { Card, PageHeader } from "@/components/ui/card";
import { ReadingsTable } from "@/components/temperatures/temp-table";
import { VoidTempLogButton } from "@/components/temperatures/void-temp-log";

export const metadata = { title: "Ronda de temperaturas" };

export default async function TempLogPage({ params }: PageProps<"/m/[module]/temperaturas/[id]">) {
  const { module: slug, id } = await params;
  const { module: mod, user } = await requireModule(slug);
  if (!moduleHasForm(mod.number, TEMP_SLUG)) notFound();

  const log = await prisma.tempLog.findUnique({
    where: { id },
    include: {
      readings: true,
      recordedBy: { select: { name: true } },
      voidedBy: { select: { name: true } },
    },
  });
  if (!log) notFound();

  const history = await prisma.auditLog.findMany({
    where: { entity: "TempLog", entityId: log.id },
    orderBy: { at: "asc" },
    include: { user: { select: { name: true } } },
  });

  const folio = formatTempFolio(log.folio);
  const date = dateToISO(log.date);
  const slot = isSlot(log.slot) ? SLOTS[log.slot] : `${log.slot}:00`;
  // En el orden del papel; un equipo que ya no exista queda al final.
  const order = (key: string) => {
    const i = COLD_UNITS.findIndex((u) => u.key === key);
    return i === -1 ? COLD_UNITS.length : i;
  };
  const readings = [...log.readings].sort((a, b) => order(a.unitKey) - order(b.unitKey));
  const deviations = readings.filter((r) => !r.conforming);
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

  return (
    <>
      <PageHeader
        backHref={`/m/${mod.slug}/${TEMP_SLUG}`}
        backLabel="Temperaturas"
        eyebrow={`${folio} · Cámaras frías y equipos`}
        title={`${longDate(date, true)} · ${slot}`}
        actions={user.isAdmin && !log.voidedAt && <VoidTempLogButton logId={log.id} label={folio} />}
      />

      <div className="grid gap-5">
        {log.voidedAt && (
          <div className="flex items-start gap-3 rounded-2xl bg-ink/[0.05] p-4 ring-1 ring-line sm:p-5">
            <Ban className="mt-0.5 size-5 shrink-0 text-ink-2" />
            <p>
              <strong>Anulada</strong> por {log.voidedBy?.name ?? "—"} · {formatDateTime(log.voidedAt)}
              <br />
              Motivo: {log.voidReason}
            </p>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Ronda" value={slot} />
          <Stat label="En rango" value={String(readings.length - deviations.length)} tone="green" />
          <Stat label="Desviaciones" value={String(deviations.length)} tone={deviations.length ? "red" : undefined} />
          <Card className="p-4 sm:p-5">
            <div className="text-[15px] text-ink-3">Registró</div>
            <div className="mt-1 truncate text-lg font-semibold">{log.recordedBy.name}</div>
            <div className="text-[13px] text-ink-3">{formatDateTime(log.createdAt)}</div>
          </Card>
        </div>

        <ReadingsTable
          rows={readings.map((r) => {
            const u = COLD_UNITS.find((c) => c.key === r.unitKey);
            return {
              key: r.id,
              name: r.unitName,
              location: u?.location ?? "",
              range: rangeLabel({ min: num(r.minC), max: num(r.maxC) }),
              temp: num(r.tempC),
              outOfService: r.outOfService,
              conforming: r.conforming,
            };
          })}
        />

        {deviations.length > 0 && (
          <section>
            <h2 className="mb-3 text-lg">Desviaciones y acciones</h2>
            <ul className="grid gap-3 md:grid-cols-2">
              {deviations.map((r) => (
                <li
                  key={r.id}
                  className={`rounded-2xl p-4 ring-1 sm:p-5 ${r.outOfService ? "bg-amber-50 text-amber-900 ring-amber-200" : "bg-red-50 text-red-900 ring-red-200"}`}
                >
                  <p className="flex items-start gap-2 font-semibold">
                    {r.outOfService ? <PowerOff className="mt-0.5 size-5 shrink-0" /> : <TriangleAlert className="mt-0.5 size-5 shrink-0" />}
                    {r.unitName}: {r.outOfService ? "fuera de servicio" : formatTemp(Number(r.tempC))}
                  </p>
                  <dl className="mt-2 grid gap-1 text-[15px]">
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

function Stat({ label, value, tone }: { label: string; value: string; tone?: "green" | "red" }) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="text-[15px] text-ink-3">{label}</div>
      <div className={`mt-1 text-2xl font-bold tabular-nums ${tone === "green" ? "text-brand-700" : tone === "red" ? "text-red-700" : ""}`}>
        {value}
      </div>
    </Card>
  );
}
