"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef } from "react";
import { buildBreadcrumbs, type BreadcrumbModule } from "@/lib/breadcrumbs";

export function BreadcrumbTrail({ modules }: { modules: BreadcrumbModule[] }) {
  const pathname = usePathname();
  const crumbs = buildBreadcrumbs(pathname, modules);
  // Siempre un renglón: si no cabe se desliza, y arranca al final para ver dónde estás.
  const listRef = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const markClipped = () => el.toggleAttribute("data-clipped", el.scrollLeft > 1);
    const toEnd = () => {
      el.scrollLeft = el.scrollWidth;
      markClipped();
    };
    toEnd();
    const ro = new ResizeObserver(toEnd);
    ro.observe(el);
    el.addEventListener("scroll", markClipped, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", markClipped);
    };
  }, [pathname]);
  return (
    <nav aria-label="Ruta de navegación" className="mb-3 min-w-0">
      <ol ref={listRef} className="scroll-x flex items-center gap-x-2 text-[15px] leading-snug whitespace-nowrap data-clipped:[mask-image:linear-gradient(to_right,transparent,#000_2.5rem)]">
        {crumbs.map((crumb, i) => {
          const current = i === crumbs.length - 1;
          return (
            <li key={`${i}-${crumb.label}`} className="flex shrink-0 items-center gap-2">
              {i > 0 && <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-ink-3" />}
              {crumb.href && !current ? (
                <Link href={crumb.href} className="pressable inline-flex min-h-11 items-center rounded-lg px-2 text-ink-2 hover:bg-ink/[0.05] hover:text-brand-700 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-500">
                  {crumb.label}
                </Link>
              ) : (
                <span aria-current={current ? "page" : undefined} className="inline-flex min-h-11 items-center px-2 font-medium text-ink">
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
