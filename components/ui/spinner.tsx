import { cn } from "@/lib/utils";

/** Indicador de actividad estilo sistema: 8 aspas que se desvanecen en secuencia. */
export function Spinner({ className, label }: { className?: string; label?: string }) {
  return (
    <span role={label ? "status" : undefined} aria-label={label} className={cn("relative inline-block size-4", className)}>
      {Array.from({ length: 8 }).map((_, i) => (
        <span
          key={i}
          aria-hidden
          className="absolute top-0 left-[calc(50%-0.0625em)] h-[30%] w-[12.5%] origin-[50%_166%] rounded-full bg-current"
          style={{
            transform: `rotate(${i * 45}deg)`,
            animation: "spinner-fade 0.8s linear infinite",
            animationDelay: `${-0.8 + i * 0.1}s`,
          }}
        />
      ))}
    </span>
  );
}
