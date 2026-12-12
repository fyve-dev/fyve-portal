/**
 * Errores en el navegador. Solo `ShownError` (mensajes nuestros, en español) se muestra tal cual;
 * cualquier otro (red, SDKs, Next) se traduce a un mensaje claro para el usuario.
 */
export class ShownError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ShownError";
  }
}

const OFFLINE = "No hay conexión a internet. Revisa la señal e intenta de nuevo.";
const GENERIC = "Algo salió mal. Intenta de nuevo; si sigue pasando, avisa al administrador.";

export function clientErrorMessage(e: unknown, fallback = GENERIC): string {
  if (e instanceof ShownError) return e.message;
  const msg = e instanceof Error ? e.message : String(e ?? "");
  if (typeof navigator !== "undefined" && navigator.onLine === false) return OFFLINE;
  if (/failed to fetch|load failed|networkerror|network request failed|network error/i.test(msg)) return OFFLINE;
  if (/client token|presigned url/i.test(msg))
    return "No se pudo autorizar la subida del archivo. Intenta de nuevo; si sigue pasando, avisa al administrador.";
  if (/unexpected response|server action/i.test(msg))
    return "El portal se actualizó o no respondió. Recarga la página e intenta de nuevo.";
  if (/aborted|abort/i.test(msg)) return "Se canceló la subida.";
  if (/too large|exceeds|maximum size|content length/i.test(msg)) return "El archivo es demasiado grande (máximo 100 MB).";
  if (/content type|not allowed/i.test(msg)) return "Ese tipo de archivo no está permitido.";
  console.error(e);
  return fallback;
}

/** Para `.catch()` de subidas: convierte el error en uno que ya se puede mostrar. */
export function toShownError(e: unknown, fallback?: string): ShownError {
  return new ShownError(clientErrorMessage(e, fallback));
}
