import { cn } from "@/lib/utils";
import Link from "next/link";
import { Children, isValidElement, type ComponentProps, type ReactNode } from "react";
import { Spinner } from "./spinner";

const variants = {
  primary: "bg-ink text-white shadow-sm hover:bg-ink/88 hover:shadow-md active:bg-ink/80",
  brand: "bg-brand-500 text-white shadow-sm hover:bg-brand-600 hover:shadow-md active:bg-brand-700",
  secondary:
    "bg-surface text-ink ring-1 ring-inset ring-line shadow-[var(--shadow-card)] hover:bg-[hsl(240_6%_98%)] hover:ring-ink/20 active:bg-canvas",
  ghost: "text-ink-2 hover:bg-ink/[0.05] hover:text-ink active:bg-ink/[0.08]",
  danger: "bg-red-600 text-white shadow-sm hover:bg-red-700 hover:shadow-md active:bg-red-800",
  "danger-ghost": "text-red-600 hover:bg-red-50 hover:text-red-700 active:bg-red-100",
} as const;

/**
 * Tamaños pensados para el dedo (iPad): md = 44 px, el mínimo de la HIG.
 * sm (40 px) solo en tablas densas; lg (56 px) para la acción principal de una pantalla.
 */
const sizes = {
  sm: "h-10 px-3.5 text-[15px] gap-1.5 rounded-[10px] [&_svg]:size-4",
  md: "h-11 px-4 text-base gap-2 rounded-xl [&_svg]:size-5",
  lg: "h-14 px-6 text-[17px] gap-2.5 rounded-2xl [&_svg]:size-5",
  icon: "size-11 rounded-xl [&_svg]:size-5",
} as const;

export type ButtonStyleProps = {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
};

export function buttonClass({ variant = "primary", size = "md" }: ButtonStyleProps = {}, className?: string) {
  return cn(
    "pressable relative inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap select-none",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500",
    "disabled:opacity-45 disabled:shadow-none aria-disabled:pointer-events-none aria-disabled:opacity-45",
    "[&_svg]:shrink-0",
    variants[variant],
    sizes[size],
    className,
  );
}

/**
 * Botón con estado de carga.
 * `loading`: muestra el indicador en lugar del icono, conserva el ancho y bloquea clics repetidos.
 */
export function Button({
  variant,
  size,
  className,
  type = "button",
  loading = false,
  disabled,
  children,
  ...props
}: ComponentProps<"button"> & ButtonStyleProps & { loading?: boolean }) {
  return (
    <button
      type={type}
      className={buttonClass({ variant, size }, cn(loading && "disabled:opacity-100", className))}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <LoadingContent>{children}</LoadingContent> : children}
    </button>
  );
}

/**
 * Sustituye el icono inicial por el spinner; si no hay icono, lo antepone.
 * Solo cuenta como icono un componente (p. ej. lucide) — nunca un elemento HTML
 * como <span>, que puede llevar texto (p. ej. "Subiendo… 40%").
 */
function LoadingContent({ children }: { children: ReactNode }) {
  const arr = Children.toArray(children);
  const [first, ...rest] = arr;
  const firstIsIcon = isValidElement(first) && typeof first.type !== "string";
  return (
    <>
      <Spinner className="size-[1.1em]" />
      {firstIsIcon ? rest : arr}
    </>
  );
}

export function ButtonLink({ variant, size, className, ...props }: ComponentProps<typeof Link> & ButtonStyleProps) {
  return <Link className={buttonClass({ variant, size }, className)} {...props} />;
}
