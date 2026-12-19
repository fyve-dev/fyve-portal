"use client";

import { Scale } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { formatAmount, MAX_QUANTITY, parseAmount, type MeasureKey, type UnitScale } from "@/lib/chemicals";
import { adjustStock } from "@/lib/chemicals-actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { AmountInput } from "./amount-input";

/** Conteo físico (solo administradores): se escribe cuánto hay y el sistema registra la diferencia. */
export function AdjustDialog({
  moduleId,
  chemical,
  onClose,
}: {
  moduleId: string;
  chemical: { id: string; name: string; measure: MeasureKey; balance: number };
  onClose: () => void;
}) {
  const router = useRouter();
  const [scale, setScale] = useState<UnitScale>(chemical.balance >= 1000 ? "big" : "base");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const counted = parseAmount(value, scale);
  const tooBig = counted !== null && counted > MAX_QUANTITY;
  const diff = counted === null ? null : counted - chemical.balance;

  const save = async () => {
    if (counted === null) return;
    setSaving(true);
    setError(null);
    try {
      const res = await adjustStock({ moduleId, chemicalId: chemical.id, counted, reason });
      if (!res.ok) return setError(res.error);
      toast.success(`${chemical.name}: quedan ${formatAmount(counted, chemical.measure)}`);
      onClose();
      router.refresh();
    } catch {
      setError("No se pudo conectar. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      wide
      onClose={onClose}
      dismissible={!saving}
      title={`Ajustar ${chemical.name}`}
      description={
        <>
          El sistema dice que quedan <span className="whitespace-nowrap">{formatAmount(chemical.balance, chemical.measure)}</span>. Escribe cuánto hay realmente.
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="grid grid-cols-1 gap-5"
      >
        <AmountInput label="Cantidad contada" measure={chemical.measure} scale={scale} value={value} onScale={setScale} onValue={setValue}>
          <p className="text-[15px] text-ink-2 tabular-nums" aria-live="polite">
            {tooBig
              ? "La cantidad es demasiado grande. Revisa la unidad."
              : diff === null
                ? "La diferencia se registra como ajuste."
                : diff === 0
                  ? "Coincide con el sistema."
                  : `${formatAmount(Math.abs(diff), chemical.measure)} ${diff > 0 ? "más" : "menos"} que en el sistema.`}
          </p>
        </AmountInput>
        <Field label="Motivo" htmlFor="adjust-reason" error={error}>
          <Input
            id="adjust-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            autoComplete="off"
            placeholder="Ej. conteo semanal, se derramó, inventario inicial"
          />
        </Field>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" size="lg" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" variant="brand" size="lg" loading={saving} disabled={counted === null || tooBig || reason.trim().length < 3}>
            <Scale /> Guardar ajuste
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
