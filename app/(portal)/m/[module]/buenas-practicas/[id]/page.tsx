import { Ban, Info, TriangleAlert } from "lucide-react";
import { notFound } from "next/navigation";
import { requireModule } from "@/lib/dal";
import { dateToISO } from "@/lib/entries";
import { moduleHasForm } from "@/lib/forms/registry";
import { CRITERIA, CRITERIA_KEYS, formatHygieneFolio, HYGIENE_SLUG, longDate, RULES_NOTE, UNIFORM_NOTE } from "@/lib/hygiene";
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/utils";
import { Card, PageHeader } from "@/components/ui/card";
import { CriteriaLegend, HygieneGrid } from "@/components/hygiene/hygiene-grid";
import { VoidHygieneButton } from "@/components/hygiene/void-hygiene";

export const metadata = { title: "Revisión de buenas prácticas" };

export default async function HygieneCheckPage({ params }: PageProps<"/m/[module]/buenas-practicas/[id]">) {
  const { module: slug, id } = await params;
  const { module: mod, user } = await requireModule(slug);
  if (!moduleHasForm(mod.number, HYGIENE_SLUG)) notFound();

  const c = await prisma.hygieneCheck.findUnique({
    where: { id },
    include: {
      rows: { orderBy: { workerName: "asc" } },
      reviewedBy: { select: { name: true } },
      voidedBy: { select: { name: true } },
    },
  });
  if (!c) notFound();

  const history = await prisma.auditLog.findMany({
    where: { entity: "HygieneCheck", entityId: c.id },
    orderBy: { at: "asc" },
    include: { user: { select: { name: true } } },
  });

  const folio = formatHygieneFolio(c.folio);
  const date = dateToISO(c.date);
  const failed = c.rows.filter((r) => !r.conforming);

  return (
    <>
      <PageHeader
        backHref={`/m/${mod.slug}/${HYGIENE_SLUG}`}
        backLabel="Buenas prácticas"
        eyebrow={`${folio} · Chequeo preoperativo`}
        title={longDate(date, true)}
        actions={user.isAdmin && !c.voidedAt && <VoidHygieneButton checkId={c.id} label={folio} />}
      />

      <div className="grid gap-5">
        {c.voidedAt && (
          <div className="flex items-start gap-3 rounded-2xl bg-ink/[0.05] p-4 ring-1 ring-line sm:p-5">
            <Ban className="mt-0.5 size-5 shrink-0 text-ink-2" />
            <p>
              <strong>Anulada</strong> por {c.voidedBy?.name ?? "—"} · {formatDateTime(c.voidedAt)}
              <br />
              Motivo: {c.voidReason}
            </p>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Presentes" value={c.rows.length} />
          <Stat label="Cumplen todo" value={c.rows.length - failed.length} tone="green" />
          <Stat label="Con observaciones" value={failed.length} tone={failed.length ? "red" : undefined} />
          <Card className="p-4 sm:p-5">
            <div className="text-[15px] text-ink-3">Revisó</div>
            <div className="mt-1 truncate text-lg font-semibold">{c.reviewedBy.name}</div>
            <div className="text-[13px] text-ink-3">{formatDateTime(c.createdAt)}</div>
          </Card>
        </div>

        <HygieneGrid rows={c.rows.map((r) => ({ id: r.id, name: r.workerName, checks: Object.fromEntries(CRITERIA_KEYS.map((k) => [k, r[k]])) as Record<(typeof CRITERIA_KEYS)[number], boolean> }))} />
        <CriteriaLegend />

        {failed.length > 0 && (
          <section>
            <h2 className="mb-3 text-lg">Observaciones y acciones</h2>
            <ul className="grid gap-3 md:grid-cols-2">
              {failed.map((r) => (
                <li key={r.id} className="rounded-2xl bg-red-50 p-4 text-red-900 ring-1 ring-red-200 sm:p-5">
                  <p className="flex items-start gap-2 font-semibold">
                    <TriangleAlert className="mt-0.5 size-5 shrink-0" />
                    {r.workerName}
                  </p>
                  <p className="mt-1 text-[15px]">
                    No cumple: {CRITERIA_KEYS.filter((k) => !r[k]).map((k) => CRITERIA[k].label.toLowerCase()).join(", ")}
                  </p>
                  <dl className="mt-2 grid gap-1 text-[15px]">
                    <div>
                      <dt className="inline font-medium">Observación: </dt>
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

        <p className="flex items-start gap-2 text-[13px] text-ink-3">
          <Info className="mt-0.5 size-4 shrink-0" />
          {UNIFORM_NOTE} {RULES_NOTE}
        </p>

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

function Stat({ label, value, tone }: { label: string; value: number; tone?: "green" | "red" }) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="text-[15px] text-ink-3">{label}</div>
      <div className={`mt-1 text-2xl font-bold tabular-nums ${tone === "green" ? "text-brand-700" : tone === "red" ? "text-red-700" : ""}`}>{value}</div>
    </Card>
  );
}
