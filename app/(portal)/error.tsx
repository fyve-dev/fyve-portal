"use client";

import { RotateCw, TriangleAlert } from "lucide-react";
import { useEffect } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";

/** Error inesperado al mostrar una página del portal: mensaje claro y forma de reintentar. */
export default function PortalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  const digest = error instanceof Error && "digest" in error ? String(error.digest ?? "") : "";

  return (
    <Card>
      <EmptyState icon={<TriangleAlert />} title={offline ? "Sin conexión a internet" : "No se pudo mostrar esta página"}>
        <p>
          {offline
            ? "Revisa la señal y vuelve a intentarlo."
            : "Ocurrió un problema inesperado. Vuelve a intentarlo; si sigue pasando, avisa al administrador."}
        </p>
        {digest && <p className="mt-1 text-[13px] text-ink-3">Código de referencia: {digest}</p>}
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          <Button onClick={() => retry()}>
            <RotateCw /> Reintentar
          </Button>
          <ButtonLink href="/" variant="secondary">
            Ir al inicio
          </ButtonLink>
        </div>
      </EmptyState>
    </Card>
  );
}
