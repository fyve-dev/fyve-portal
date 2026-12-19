import Image from "next/image";
import Link from "next/link";
import { getAccessibleModules, requireUser } from "@/lib/dal";
import { formsForModule } from "@/lib/forms/registry";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/card";
import { MobileNav, SidebarNav } from "./sidebar-nav";
import { RAIL } from "./rail";
import { SidebarToggle } from "./shell-frame";
import { UserMenu } from "./user-menu";

export async function Sidebar() {
  const user = await requireUser();
  const modules = await getAccessibleModules(user);
  // Rutas de formularios: dentro de ellas se marca "Formularios" (no "Módulos").
  const formPrefixes = modules.flatMap((m) => formsForModule(m.number).map((f) => `/m/${m.slug}/${f.slug}`));
  const userInfo = { name: user.name, username: user.username, isAdmin: user.isAdmin };

  const content = (
    <>
      <SidebarNav formPrefixes={formPrefixes} isAdmin={user.isAdmin} canManageProducts={user.canManageProducts} canManageSuppliers={user.canManageSuppliers} />
      <UserMenu user={userInfo} />
    </>
  );

  return (
    <>
      {/* Escritorio / iPad horizontal: contraíble a una barra de iconos */}
      <aside className="no-print sticky top-0 hidden h-dvh min-w-0 flex-col overflow-hidden border-r border-line bg-[hsl(240_6%_95%)] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] lg:flex">
        <div className="flex items-center gap-1 py-3 pr-2 pl-1 lg:group-data-[collapsed]/shell:flex-col lg:group-data-[collapsed]/shell:px-0">
          <Brand />
          <SidebarToggle />
        </div>
        {content}
      </aside>
      {/* Móvil / iPad vertical */}
      <MobileNav brand={<Brand />}>{content}</MobileNav>
    </>
  );
}

function Brand() {
  return (
    <Link
      href="/"
      title="Inicio"
      className={cn(
        "chrome flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-xl px-3 max-lg:inline-flex max-lg:px-1",
        "lg:group-data-[collapsed]/shell:flex-none lg:group-data-[collapsed]/shell:px-0",
      )}
    >
      <Image src="/fyve-logo.png" alt="" width={36} height={36} className="shrink-0 rounded-full" />
      <div className={cn("min-w-0 leading-tight whitespace-nowrap", RAIL.hide)}>
        <div className="text-[17px] font-semibold tracking-[-0.01em]">FYVE</div>
        <div className="truncate text-[13px] text-ink-3">Portal de Calidad</div>
      </div>
    </Link>
  );
}

export function SidebarSkeleton() {
  return (
    <aside className="no-print hidden h-dvh flex-col gap-2 border-r border-line bg-[hsl(240_6%_95%)] p-4 lg:flex">
      <Skeleton className="mb-4 h-9 w-32" />
      {Array.from({ length: 8 }).map((_, i) => (
        <Skeleton key={i} className="h-9" />
      ))}
    </aside>
  );
}
