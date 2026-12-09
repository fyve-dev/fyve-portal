import { cookies } from "next/headers";
import { Suspense } from "react";
import { Sidebar, SidebarSkeleton } from "@/components/shell/sidebar";
import { SIDEBAR_COOKIE } from "@/components/shell/rail";
import { ShellFrame } from "@/components/shell/shell-frame";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";

export default async function PortalLayout({ children }: LayoutProps<"/">) {
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === "1";
  return (
    <ShellFrame initialCollapsed={collapsed}>
      <Suspense fallback={<SidebarSkeleton />}>
        <Sidebar />
      </Suspense>
      <main className="min-w-0 px-5 pt-5 pb-[calc(3rem+env(safe-area-inset-bottom))] sm:px-8 sm:pt-6 lg:px-10 lg:pt-7 xl:px-14">
        <div className="mx-auto max-w-6xl">
          <Suspense fallback={<div aria-hidden="true" className="mb-3 h-11" />}>
            <Breadcrumbs />
          </Suspense>
          {children}
        </div>
      </main>
    </ShellFrame>
  );
}
