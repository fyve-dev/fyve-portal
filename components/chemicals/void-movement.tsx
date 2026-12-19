"use client";

import { Ban } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { voidMovement } from "@/lib/chemicals-actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Textarea } from "@/components/ui/field";

/** Anular (nunca borrar): el registro queda en el historial con el motivo. */
export function VoidMovementButton({ movementId, label }: { movementId: string; label: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const confirm = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await voidMovement({ id: movementId, reason });
      if (!res.ok) return setError(res.error);
      toast.success("Movimiento anulado");
      setOpen(false);
      router.refresh();
    } catch {
      setError("No se pudo conectar para anular el movimiento. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Button variant="danger-ghost" onClick={() => setOpen(true)}>
        <Ban /> Anular
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        dismissible={!saving}
        title={`¿Anular ${label}?`}
        description="El registro no se borra: queda en el historial marcado como anulado, con tu nombre y el motivo."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            confirm();
          }}
          className="grid grid-cols-1 gap-5"
        >
          <Field label="Motivo" htmlFor="void-reason" error={error}>
            <Textarea
              id="void-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={300}
              required
              data-autofocus
              placeholder="Ej. capturado dos veces, cantidad equivocada…"
            />
          </Field>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" variant="danger" loading={saving} disabled={reason.trim().length < 3}>
              Anular movimiento
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
