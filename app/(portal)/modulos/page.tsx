import { FolderOpen } from "lucide-react";
import { requireUser } from "@/lib/dal";
import { loadExplorer } from "@/lib/explorer";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { HomeExplorer } from "@/components/shell/home-explorer";

export const metadata = { title: "Módulos" };

export default async function ModulesPage() {
  const user = await requireUser();
  const { modules, homeModules, homeDocs, truncated } = await loadExplorer(user);
  return (
    <>
      <PageHeader backHref="/" title="Módulos" description="Los módulos del sistema FSSC 22000 a los que tienes acceso. Busca por número, nombre o documento." />
      {modules.length === 0 ? (
        <Card>
          <EmptyState icon={<FolderOpen />} title="Aún no tienes módulos asignados">
            Pide al administrador que te dé acceso a los módulos con los que trabajas.
          </EmptyState>
        </Card>
      ) : (
        <HomeExplorer modules={homeModules} docs={homeDocs} truncated={truncated} />
      )}
    </>
  );
}
