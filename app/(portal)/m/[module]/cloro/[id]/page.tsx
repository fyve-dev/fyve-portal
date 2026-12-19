import { Ban, CircleCheckBig, TriangleAlert } from "lucide-react";
import { notFound } from "next/navigation";
import { requireModule } from "@/lib/dal";
import { dateToISO } from "@/lib/entries";
import { moduleHasForm } from "@/lib/forms/registry";
import { prisma } from "@/lib/prisma";
import { longDate } from "@/lib/temperatures";
import { cn, formatDateTime } from "@/lib/utils";
import { formatRange, formatWaterFolio, WATER_SLUG } from "@/lib/water";
import { Card, PageHeader } from "@/components/ui/card";
import { VoidWaterCheckButton } from "@/components/water/void-water-check";

export const metadata = { title: "Revisión de cloro y pH" };

export default async function WaterCheckPage({ params }: PageProps<"/m/[module]/cloro/[id]">) {
  const { module: slug, id } = await params;
  const { module: mod, user } = await requireModule(slug);
  if (!moduleHasForm(mod.number, WATER_SLUG)) notFound();

  const check = await prisma.waterCheck.findUnique({
    where: { id },
    include: { recordedBy: { select: { name: true } }, voidedBy: { select: { name: true } } },
  });
  if (!check) notFound();

  const history = await prisma.auditLog.findMany({
    where: { entity: "WaterCheck", entityId: check.id },
    orderBy: { at: "asc" },
    include: { user: { select: { name: true } } },
  });
  const folio = formatWaterFolio(check.folio);

  return (
    <>
      <PageHeader
        backHref={`/m/${mod.slug}/${WATER_SLUG}`}
        backLabel="Cloro y pH"
        eyebrow={`${folio} · Cloro residual y pH en agua`}
        title={longDate(dateToISO(check.date), true)}
        actions={user.isAdmin && !check.voidedAt && <VoidWaterCheckButton checkId={check.id} label={folio} />}
      />

      <div className="grid gap-5">
        {check.voidedAt && (
          <div className="flex items-start gap-3 rounded-2xl bg-ink/[0.05] p-4 ring-1 ring-line sm:p-5">
            <Ban className="mt-0.5 size-5 shrink-0 text-ink-2" />
            <p className="min-w-0 break-words">
              <strong>Anulada</strong> por {check.voidedBy?.name ?? "—"} · {formatDateTime(check.voidedAt)}
              <br />
              Motivo: {check.voidReason}
            </p>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <Reading
            label="Cloro residual"
            value={Number(check.chlorinePpm)}
            unit="ppm"
            ok={check.chlorineOk}
            range={formatRange({ min: Number(check.chlorineMin), max: Number(check.chlorineMax) })}
          />
          <Reading
            label="pH"
            value={Number(check.ph)}
            ok={check.phOk}
            range={formatRange({ min: Number(check.phMin), max: Number(check.phMax) })}
          />
        </div>

        {!check.conforming && (
          <section className="rounded-2xl bg-red-50 p-4 text-red-900 ring-1 ring-red-200 sm:p-5">
            <h2 className="flex items-center gap-2 text-lg">
              <TriangleAlert className="size-5 shrink-0" /> Desviación y acción
            </h2>
            <dl className="mt-2 grid gap-1 break-words">
              <div>
                <dt className="inline font-medium">Qué pasó: </dt>
                <dd className="inline">{check.observation}</dd>
              </div>
              <div>
                <dt className="inline font-medium">Acción: </dt>
                <dd className="inline">{check.correctiveAction}</dd>
              </div>
            </dl>
          </section>
        )}

        <Card className="p-4 sm:p-5">
          <dl className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-[15px] text-ink-3">Muestreó</dt>
              <dd className="mt-0.5 font-semibold">{check.recordedBy.name}</dd>
              <dd className="text-[13px] text-ink-3">{formatDateTime(check.createdAt)}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[15px] text-ink-3">Instrumento de medición</dt>
              <dd className="mt-0.5 font-semibold">{check.instrument}</dd>
            </div>
          </dl>
        </Card>

        <Card className="p-4 sm:p-5">
          <h2 className="mb-3 text-lg">Historial</h2>
          <ul className="grid gap-2 text-[15px] break-words">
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

function Reading({ label, value, unit, ok, range }: { label: string; value: number; unit?: string; ok: boolean; range: string }) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="text-[15px] text-ink-3">{label}</div>
      <div className={cn("mt-1 text-4xl font-bold tabular-nums", ok ? "text-brand-700" : "text-red-700")}>
        {value}
        {unit && <span className="ml-1.5 text-xl font-semibold">{unit}</span>}
      </div>
      <div className={cn("mt-2 flex items-center gap-1.5 text-[15px] font-medium", ok ? "text-brand-700" : "text-red-700")}>
        {ok ? <CircleCheckBig className="size-4 shrink-0" /> : <TriangleAlert className="size-4 shrink-0" />}
        {ok ? "En rango" : "Fuera de rango"}
        <span className="font-normal text-ink-3">
          · {range}
          {unit && ` ${unit}`}
        </span>
      </div>
    </Card>
  );
}
