import { ClipboardList } from "lucide-react";
import { requireUser } from "@/lib/dal";
import { loadForms } from "@/lib/explorer";
import { ModuleIcon } from "@/lib/module-icons";
import { moduleLabel } from "@/lib/modules";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";

export const metadata = { title: "Formularios" };

export default async function FormsPage() {
  const user = await requireUser();
  const forms = await loadForms(user);
  return (
    <>
      <PageHeader backHref="/" title="Formularios" description="Registros digitales (FCAL / FMTTO): llena uno nuevo o consulta los anteriores." />
      {forms.length === 0 ? (
        <Card>
          <EmptyState icon={<ClipboardList />} title="Sin formularios disponibles">
            Los formatos digitales aparecerán aquí conforme se habiliten en tus módulos.
          </EmptyState>
        </Card>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,22rem),1fr))] gap-4">
          {forms.map((f) => (
            <li key={f.href}>
              <Card className="flex h-full flex-col gap-4 p-4 sm:p-5">
                <div className="flex items-start gap-4">
                  <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-200/70">
                    <f.icon className="size-7" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg">{f.title}</h2>
                    <p className="text-[15px] text-ink-3 tabular-nums">{f.codes.join(" · ")}</p>
                    <p className="mt-1 text-[15px] text-ink-2">{f.description}</p>
                  </div>
                </div>
                <div className="mt-auto flex items-center gap-2 text-[13px] text-ink-3">
                  <ModuleIcon number={f.moduleNumber} className="size-4" />
                  {moduleLabel(f.moduleNumber, f.moduleName)}
                </div>
                {/* Si las dos etiquetas no caben lado a lado, se apilan en vez de desbordar. */}
                <div className="flex flex-wrap gap-3">
                  {f.canSubmit ? (
                    <ButtonLink href={f.newHref} variant="brand" size="lg" className="flex-1">
                      <f.icon /> {f.newLabel}
                    </ButtonLink>
                  ) : null}
                  <ButtonLink href={f.href} variant="secondary" size="lg" className="flex-1">
                    <ClipboardList /> Ver registros
                  </ButtonLink>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
