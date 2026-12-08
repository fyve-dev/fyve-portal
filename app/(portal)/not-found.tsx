import { FileQuestion } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";

export default function NotFound() {
  return (
    <Card>
      <EmptyState icon={<FileQuestion />} title="No encontramos lo que buscas">
        <ButtonLink href="/" variant="secondary" className="mt-4">
          Ir al inicio
        </ButtonLink>
      </EmptyState>
    </Card>
  );
}
