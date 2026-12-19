import { ClipboardList } from "lucide-react";
import Link from "next/link";
import type { FormDef } from "@/lib/forms/registry";
import { ButtonLink } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";

/** Formularios (registros) de un módulo o de una de sus carpetas. */
export function FormCards({ moduleSlug, forms, canSubmit }: { moduleSlug: string; forms: FormDef[]; canSubmit: boolean }) {
  if (forms.length === 0)
    return (
      <Card>
        <EmptyState icon={<ClipboardList />} title="Formatos digitales en camino">
          Aquí se llenarán los registros (FCAL / FMTTO), con folio, firmas e historial.
        </EmptyState>
      </Card>
    );
  return (
    <ul className={forms.length > 1 ? "grid gap-4 md:grid-cols-2" : "grid gap-4"}>
      {forms.map((f) => (
        <li key={f.slug}>
          <Card className="flex h-full flex-col gap-4 p-4 sm:p-5">
            <Link href={`/m/${moduleSlug}/${f.slug}`} className="pressable flex items-start gap-4 rounded-xl">
              <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                <f.icon className="size-7" />
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-medium text-ink-3">{f.codes.join(" · ")}</span>
                <span className="block text-lg font-semibold">{f.title}</span>
                <span className="block text-[15px] text-ink-2">{f.description}</span>
              </span>
            </Link>
            <div className="mt-auto flex flex-wrap gap-2">
              {canSubmit && (
                <ButtonLink href={`/m/${moduleSlug}/${f.slug}/nueva`} variant="brand" size="lg" className="flex-1">
                  <f.icon /> {f.newLabel}
                </ButtonLink>
              )}
              <ButtonLink href={`/m/${moduleSlug}/${f.slug}`} variant="secondary" size="lg" className="flex-1">
                <ClipboardList /> Ver registros
              </ButtonLink>
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}
