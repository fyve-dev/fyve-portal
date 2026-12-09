import { Suspense } from "react";
import { Sidebar, SidebarSkeleton } from "@/components/shell/sidebar";

export default function PortalLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] lg:grid lg:grid-cols-[18rem_1fr]">
      <Suspense fallback={<SidebarSkeleton />}>
        <Sidebar />
      </Suspense>
      <main className="min-w-0 px-5 pt-6 pb-[calc(4rem+env(safe-area-inset-bottom))] sm:px-8 sm:pt-8 lg:px-10 lg:pt-10 xl:px-14">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
