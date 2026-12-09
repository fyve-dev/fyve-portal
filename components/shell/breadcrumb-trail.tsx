"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { buildBreadcrumbs, type BreadcrumbModule } from "@/lib/breadcrumbs";

export function BreadcrumbTrail({ modules }: { modules: BreadcrumbModule[] }) {
  const crumbs = buildBreadcrumbs(usePathname(), modules);
  return (
    <nav aria-label="Ruta de navegación" className="mb-3 min-w-0">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] leading-snug">
        {crumbs.map((crumb, i) => {
          const current = i === crumbs.length - 1;
          return (
            <li key={`${i}-${crumb.label}`} className="flex max-w-full min-w-0 items-center gap-2">
              {i > 0 && <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-ink-3" />}
              {crumb.href && !current ? (
                <Link href={crumb.href} className="pressable inline-flex min-h-11 min-w-0 items-center rounded-lg px-2 break-words text-ink-2 hover:bg-ink/[0.05] hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500">
                  {crumb.label}
                </Link>
              ) : (
                <span aria-current={current ? "page" : undefined} className="inline-flex min-h-11 min-w-0 items-center px-2 break-words font-medium text-ink">
                  {crumb.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
