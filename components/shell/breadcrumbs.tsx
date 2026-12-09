import { getAccessibleModules, requireUser } from "@/lib/dal";
import { BreadcrumbTrail } from "./breadcrumb-trail";

export async function Breadcrumbs() {
  const user = await requireUser();
  const modules = await getAccessibleModules(user);
  return <BreadcrumbTrail modules={modules.map(({ number, name, slug }) => ({ number, name, slug }))} />;
}
