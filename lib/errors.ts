import { Prisma } from "@prisma/client";
import { z } from "./zod-es";

/** Error pensado para mostrarse tal cual al usuario (en español claro). */
export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserError";
  }
}

export const GENERIC_ERROR = "Algo salió mal. Intenta de nuevo; si sigue pasando, avisa al administrador.";

/**
 * Convierte cualquier error en un mensaje que se puede mostrar al usuario.
 * Solo los `UserError` pasan su texto; lo demás (Prisma, red, Next) se traduce o
 * se reemplaza por un mensaje genérico, y el detalle técnico va a los logs.
 */
export function userMessage(e: unknown, context = "action"): string {
  if (e instanceof UserError) return e.message;
  if (e instanceof z.ZodError) return e.issues[0]?.message ?? "Revisa los datos e intenta de nuevo.";

  const digest = typeof e === "object" && e && "digest" in e ? String((e as { digest: unknown }).digest) : "";
  if (digest.startsWith("NEXT_REDIRECT")) return "Tu sesión terminó. Vuelve a iniciar sesión.";
  if (digest.startsWith("NEXT_HTTP_ERROR_FALLBACK;403")) return "No tienes permiso para hacer esto.";
  if (digest.startsWith("NEXT_HTTP_ERROR_FALLBACK;404")) return "No se encontró lo que buscas. Puede que ya no exista.";
  if (digest.startsWith("NEXT_HTTP_ERROR_FALLBACK;401")) return "Tu sesión terminó. Vuelve a iniciar sesión.";

  console.error(`[${context}]`, e); // el detalle técnico siempre queda en los logs
  return prismaMessage(e) ?? GENERIC_ERROR;
}

const DB_UNREACHABLE = "No pudimos conectar con la base de datos. Intenta de nuevo en un momento.";

/** Traducción de errores conocidos de Prisma; null si no es uno de ellos. */
function prismaMessage(e: unknown): string | null {
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === "P2002") return "Ya existe un registro con esos datos.";
    if (e.code === "P2025") return "Este registro ya no existe o cambió. Recarga la página.";
    if (e.code === "P2034") return "Alguien más guardó cambios al mismo tiempo. Intenta de nuevo.";
    if (["P1001", "P1002", "P1008", "P1017", "P2024"].includes(e.code)) return DB_UNREACHABLE;
  }
  if (e instanceof Prisma.PrismaClientInitializationError) return DB_UNREACHABLE;
  return null;
}

/** Resultado de error estándar para server actions. */
export function failResult(e: unknown, context?: string): { ok: false; error: string } {
  return { ok: false, error: userMessage(e, context) };
}
