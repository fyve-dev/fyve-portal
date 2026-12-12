import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export function Card({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("rounded-[var(--radius-card)] bg-surface shadow-[var(--shadow-card)] ring-1 ring-line/70", className)}
      {...props}
    />
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  backHref,
  backLabel = "Inicio",
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** Botón grande de regreso (iPad): siempre visible en sub-páginas. */
  backHref?: string;
  backLabel?: ReactNode;
}) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {backHref && <BackLink href={backHref}>{backLabel}</BackLink>}
        {eyebrow && <div className="mb-1 text-[15px] font-medium text-ink-3">{eyebrow}</div>}
        <h1>{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-ink-2">{description}</p>}
      </div>
      {actions && <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/** Píldora de regreso de 44 px, como el botón "atrás" de iPadOS. */
export function BackLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "pressable chrome mb-2 inline-flex h-11 max-w-full items-center gap-1 rounded-full pr-4 pl-2 text-base font-medium text-brand-700 hover:bg-brand-50 active:bg-brand-100",
        className,
      )}
    >
      <ChevronLeft className="size-6 shrink-0" />
      <span className="truncate">{children}</span>
    </Link>
  );
}

export function EmptyState({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      {icon && <div className="mb-1 text-ink-3 [&_svg]:size-10">{icon}</div>}
      <p className="text-lg font-medium text-ink">{title}</p>
      {children && <div className="max-w-sm text-[15px] text-ink-2">{children}</div>}
    </div>
  );
}

const badgeTones = {
  neutral: "bg-ink/5 text-ink-2",
  green: "bg-brand-50 text-brand-700 ring-brand-200",
  amber: "bg-amber-50 text-amber-700 ring-amber-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  blue: "bg-sky-50 text-sky-700 ring-sky-200",
} as const;

export function Badge({ tone = "neutral", className, ...props }: ComponentProps<"span"> & { tone?: keyof typeof badgeTones }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[13px] font-medium ring-1 ring-inset ring-transparent",
        badgeTones[tone],
        className,
      )}
      {...props}
    />
  );
}

export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div aria-hidden className={cn("skeleton rounded-lg", className)} style={style} />;
}
