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
      <aside className="no-print sticky top-0 hidden h-dvh flex-col border-r border-line bg-[hsl(240_6%_95%)] lg:flex">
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
    <Link href="/" className="flex items-center gap-2.5 px-5 pt-5 pb-4">
      <Image src="/fyve-logo.png" alt="" width={32} height={32} className="rounded-full" />
      <div className="leading-tight">
        <div className="text-[15px] font-semibold tracking-[-0.01em]">FYVE</div>
        <div className="text-xs text-ink-3">Portal de Calidad</div>
      </div>
    </Link>
  );
}

export function SidebarSkeleton() {
  return (
    <aside className="no-print hidden h-dvh flex-col gap-2 border-r border-line bg-[hsl(240_6%_95%)] p-5 lg:flex">
      <Skeleton className="mb-4 h-8 w-32" />
      {Array.from({ length: 12 }).map((_, i) => (
        <Skeleton key={i} className="h-6" />
      ))}
    </aside>
  );
}
