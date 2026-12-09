import Image from "next/image";
import Link from "next/link";
import { getAccessibleModules, requireUser } from "@/lib/dal";
import { Skeleton } from "@/components/ui/card";
import { MobileNav, SidebarNav, type NavModule } from "./sidebar-nav";
import { UserMenu } from "./user-menu";

export async function Sidebar() {
  const user = await requireUser();
  const modules = await getAccessibleModules(user);
  const nav: NavModule[] = modules.map((m) => ({ slug: m.slug, number: m.number, name: m.name }));
  const userInfo = { name: user.name, username: user.username, isAdmin: user.isAdmin };

  const content = (
    <>
      <SidebarNav modules={nav} isAdmin={user.isAdmin} />
      <UserMenu user={userInfo} />
    </>
  );

  return (
    <>
      {/* Escritorio */}
      <aside className="no-print sticky top-0 hidden h-dvh flex-col border-r border-line bg-[hsl(240_6%_95%)] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] lg:flex">
        <Brand />
        {content}
      </aside>
      {/* Móvil */}
      <MobileNav brand={<Brand />}>{content}</MobileNav>
    </>
  );
}

function Brand() {
  return (
    <Link href="/" className="chrome flex min-h-11 items-center gap-3 px-5 pt-5 pb-4 max-lg:inline-flex max-lg:px-1 max-lg:py-0">
      <Image src="/fyve-logo.png" alt="" width={36} height={36} className="rounded-full" />
      <div className="leading-tight">
        <div className="text-[17px] font-semibold tracking-[-0.01em]">FYVE</div>
        <div className="text-[13px] text-ink-3">Portal de Calidad</div>
      </div>
    </Link>
  );
}

export function SidebarSkeleton() {
  return (
    <aside className="no-print hidden h-dvh flex-col gap-2 border-r border-line bg-[hsl(240_6%_95%)] p-5 lg:flex">
      <Skeleton className="mb-4 h-8 w-32" />
      {Array.from({ length: 12 }).map((_, i) => (
        <Skeleton key={i} className="h-9" />
      ))}
    </aside>
  );
}
