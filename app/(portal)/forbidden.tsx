import { Lock } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";

export default function Forbidden() {
  return (
    <Card>
      <EmptyState icon={<Lock />} title="No tienes acceso a esta sección">
        <p>Si necesitas entrar, pide al administrador que te dé permiso.</p>
        <ButtonLink href="/" variant="secondary" className="mt-4">
          Ir al inicio
        </ButtonLink>
      </EmptyState>
    </Card>
  );
}
