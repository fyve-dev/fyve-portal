"use client";

import { Check, ChevronDown, Droplets, Plus, Wheat } from "lucide-react";
import { useState } from "react";
import { chemicalSchema, MEASURES, type ChemicalFields, type ChemicalInput } from "@/lib/chemicals";
import { saveChemical, type SavedItem } from "@/lib/chemicals-actions";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Checkbox, Field, Input } from "@/components/ui/field";
import { SegmentedControl } from "@/components/ui/segmented";

export type EditableChemical = ChemicalFields & { id: string; movements: number };

type TextKey = Exclude<keyof ChemicalInput, "measure" | "hasDataSheet" | "dataSheetCurrent" | "hasSds" | "sdsCurrent">;

const SAFETY: { key: TextKey; label: string; placeholder: string; max: number }[] = [
  { key: "physicalHazard", label: "Peligro", placeholder: "Ej. Lesiones oculares graves", max: 300 },
  { key: "healthHazard", label: "Peligro para la salud", placeholder: "Ej. 1B", max: 60 },
  { key: "hazardCodes", label: "Indicación de peligro", placeholder: "Ej. H318", max: 120 },
  { key: "incompatibility", label: "No mezclar con", placeholder: "Ej. Ácidos, amoniaco", max: 300 },
];

/** Alta o edición de un químico: lo básico a la vista y la seguridad (FCAL-25) en una sección que se abre. */
export function ChemicalDialog({
  open,
  onClose,
  moduleId,
  chemical,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  moduleId: string;
  chemical?: EditableChemical;
  onSaved: (chemical: SavedItem) => void;
}) {
  const [f, setF] = useState<ChemicalInput>(() => ({
    name: chemical?.name ?? "",
    brand: chemical?.brand ?? "",
    measure: chemical?.measure ?? "ML",
    intendedUse: chemical?.intendedUse ?? "",
    location: chemical?.location ?? "",
    physicalHazard: chemical?.physicalHazard ?? "",
    healthHazard: chemical?.healthHazard ?? "",
    hazardCodes: chemical?.hazardCodes ?? "",
    incompatibility: chemical?.incompatibility ?? "",
    hasDataSheet: chemical?.hasDataSheet ?? false,
    dataSheetCurrent: chemical?.dataSheetCurrent ?? false,
    hasSds: chemical?.hasSds ?? false,
    sdsCurrent: chemical?.sdsCurrent ?? false,
  }));
  const [more, setMore] = useState(!!chemical);
  const [error, setError] = useState<{ key: string; message: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const locked = !!chemical && chemical.movements > 0;

  const set = (patch: Partial<ChemicalInput>) => {
    setF((prev) => ({ ...prev, ...patch }));
    setError(null);
  };
  const save = async () => {
    const parsed = chemicalSchema.safeParse(f);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return setError({ key: String(issue.path[0]), message: issue.message });
    }
    setSaving(true);
    setError(null);
    try {
      const res = await saveChemical({ moduleId, id: chemical?.id, fields: f });
      if (!res.ok) return setError({ key: "form", message: res.error });
      onSaved(res.data!);
    } catch {
      setError({ key: "form", message: "No se pudo conectar. Intenta de nuevo." });
    } finally {
      setSaving(false);
    }
  };

  const field = (key: TextKey, label: string, placeholder: string, max: number, autofocus = false) => (
    <Field key={key} label={label} htmlFor={`chem-${key}`} error={error?.key === key ? error.message : null}>
      <Input
        id={`chem-${key}`}
        data-autofocus={autofocus || undefined}
        value={f[key]}
        onChange={(e) => set({ [key]: e.target.value })}
        autoCapitalize="sentences"
        autoComplete="off"
        maxLength={max}
        placeholder={placeholder}
        aria-invalid={error?.key === key || undefined}
      />
    </Field>
  );

  return (
    <Dialog open={open} onClose={onClose} dismissible={!saving} wide title={chemical ? "Editar químico" : "Agregar químico"}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="grid grid-cols-1 gap-5"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {field("name", "Nombre", "Ej. Cloro blanqueador", 120, !chemical)}
          {field("brand", "Marca", "Opcional", 80)}
        </div>
        <Field
          label="¿Cómo se mide?"
          hint={locked ? "No se puede cambiar porque ya tiene movimientos." : undefined}
          error={error?.key === "measure" ? error.message : null}
        >
          <SegmentedControl
            aria-label="Cómo se mide"
            size="lg"
            fullWidth
            disabled={locked}
            value={f.measure}
            onChange={(measure) => set({ measure })}
            options={[
              { value: "ML", label: <>{MEASURES.ML.label}<span className="max-sm:hidden"> (ml, L)</span></>, icon: <Droplets className="max-sm:hidden" /> },
              { value: "G", label: <>{MEASURES.G.label}<span className="max-sm:hidden"> (g, kg)</span></>, icon: <Wheat className="max-sm:hidden" /> },
            ]}
          />
        </Field>

        <button
          type="button"
          aria-expanded={more}
          onClick={() => setMore((v) => !v)}
          className="pressable flex min-h-12 items-center justify-between gap-3 rounded-xl bg-canvas px-4 text-left font-medium ring-1 ring-line"
        >
          Uso y seguridad (opcional)
          <ChevronDown className={cn("size-5 shrink-0 text-ink-3 transition-transform", more && "rotate-180")} />
        </button>
        {more && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {field("intendedUse", "Uso previsto", "Ej. Desinfección de superficies", 200)}
            {field("location", "Lugar de ubicación", "Ej. Almacén de químicos", 120)}
            {SAFETY.map((s) => field(s.key, s.label, s.placeholder, s.max))}
            <div className="grid content-start">
              <span className="text-[15px] font-medium text-ink-2">Ficha técnica</span>
              <Checkbox label="Existe" checked={f.hasDataSheet} onChange={(e) => set({ hasDataSheet: e.target.checked })} />
              <Checkbox label="Está actualizada" checked={f.dataSheetCurrent} onChange={(e) => set({ dataSheetCurrent: e.target.checked })} />
            </div>
            <div className="grid content-start">
              <span className="text-[15px] font-medium text-ink-2">Hoja de datos de seguridad</span>
              <Checkbox label="Existe" checked={f.hasSds} onChange={(e) => set({ hasSds: e.target.checked })} />
              <Checkbox label="Está actualizada" checked={f.sdsCurrent} onChange={(e) => set({ sdsCurrent: e.target.checked })} />
            </div>
          </div>
        )}

        {error?.key === "form" && (
          <p role="alert" className="text-[15px] text-red-600">
            {error.message}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" size="lg" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" variant="brand" size="lg" loading={saving}>
            {chemical ? <Check /> : <Plus />} {chemical ? "Guardar" : "Agregar"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
