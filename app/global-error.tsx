"use client";

/** Último recurso si falla el layout raíz. Sin estilos globales: todo en línea. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="es-MX">
      <body style={{ margin: 0, fontFamily: "-apple-system, system-ui, sans-serif", background: "#f6f6f7", color: "#1d1d1f" }}>
        <title>Error · FYVE</title>
        <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "24px" }}>
          <div style={{ maxWidth: 420, textAlign: "center" }}>
            <h1 style={{ fontSize: 24, margin: "0 0 8px" }}>No se pudo cargar el portal</h1>
            <p style={{ fontSize: 17, lineHeight: 1.45, color: "#6e6e73", margin: "0 0 24px" }}>
              Revisa tu conexión a internet y vuelve a intentarlo. Si sigue pasando, avisa al administrador.
            </p>
            <button
              onClick={() => retry()}
              style={{ minHeight: 52, padding: "0 28px", fontSize: 17, fontWeight: 600, border: 0, borderRadius: 14, background: "#1d1d1f", color: "#fff" }}
            >
              Reintentar
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
