"use client";

import { Archive, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { createSupplier, setSupplierActive, updateSupplier } from "@/lib/catalog-actions";
import { SUPPLIER_OPTIONAL_FIELDS, supplierSchema, type SupplierFields } from "@/lib/catalog";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/field";

type Values = Record<keyof SupplierFields, string>;

export type SupplierFormData = { id: string; active: boolean; entryCount: number } & { [K in keyof SupplierFields]: SupplierFields[K] };

function toValues(s?: SupplierFormData): Values {
  const v = { code: s?.code ?? "", name: s?.name ?? "" } as Values;
  for (const k of SUPPLIER_OPTIONAL_FIELDS) v[k] = s?.[k] ?? "";
  return v;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="p-4 sm:p-6">
      <h2 className="mb-4 text-lg">{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </Card>
  );
}

export function SupplierForm({ supplier }: { supplier?: SupplierFormData }) {
  const router = useRouter();
  const [v, setV] = useState<Values>(() => toValues(supplier));
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof Values, string>>>({});
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [toggling, setToggling] = useState(false);

  const bind = (k: keyof Values) => ({
    id: `s-${k}`,
    value: v[k],
    "aria-invalid": fieldErrors[k] ? true : undefined,
    onChange: (e: { target: { value: string } }) => {
      setV((prev) => ({ ...prev, [k]: e.target.value }));
      if (fieldErrors[k]) setFieldErrors((prev) => ({ ...prev, [k]: undefined }));
    },
  });
  const err = (k: keyof Values) => fieldErrors[k];

  const save = async () => {
    setError(null);
    // Validación junto a cada campo, con las mismas reglas que el servidor.
    const check = supplierSchema.safeParse(v);
    if (!check.success) {
      const errs: Partial<Record<keyof Values, string>> = {};
      for (const issue of check.error.issues) {
        const k = issue.path[0] as keyof Values;
        errs[k] ??= issue.message;
      }
      setFieldErrors(errs);
      document.getElementById(`s-${Object.keys(errs)[0]}`)?.focus();
      return;
    }
    setFieldErrors({});
    setSaving(true);
    try {
      const res = supplier ? await updateSupplier({ id: supplier.id, ...v }) : await createSupplier(v);
      if (!res.ok) return setError(res.error);
      toast.success(supplier ? "Cambios guardados" : "Proveedor creado");
      if (!supplier && res.data) router.replace(`/admin/proveedores/${res.data.id}`);
      else router.refresh();
    } catch {
      setError("No se pudo conectar para guardar el proveedor. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async () => {
    if (!supplier) return;
    setToggling(true);
    try {
      const res = await setSupplierActive({ id: supplier.id, active: !supplier.active });
      setConfirm(false);
      if (!res.ok) return toast.error(res.error);
      toast.success(supplier.active ? "Proveedor archivado" : "Proveedor restaurado");
      router.refresh();
    } catch {
      toast.error("No se pudo cambiar el estado del proveedor. Intenta de nuevo.");
    } finally {
      setToggling(false);
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="grid gap-5 pb-[env(safe-area-inset-bottom)]"
    >
      {supplier && !supplier.active && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 p-4 text-amber-800 ring-1 ring-amber-200 sm:p-5">
          <Badge tone="amber">Archivado</Badge> No aparece en los formularios.
        </div>
      )}

      <Section title="Datos generales">
        <Field label="Código" htmlFor="s-code" error={err("code")}>
          <Input {...bind("code")} required maxLength={16} autoCapitalize="characters" autoCorrect="off" spellCheck={false} />
        </Field>
        <Field
          label="Nombre comercial"
          htmlFor="s-name"
          error={err("name")}
          hint="Si no tiene nombre comercial, escribe el nombre de la persona."
        >
          <Input {...bind("name")} required maxLength={160} autoCapitalize="characters" />
        </Field>
        <Field
          label="Razón social (opcional)"
          htmlFor="s-legalName"
          error={err("legalName")}
          hint="Para personas físicas, escribe el nombre completo con el que factura."
          className="sm:col-span-2"
        >
          <Input {...bind("legalName")} maxLength={160} autoCapitalize="characters" />
        </Field>
        <Field label="RFC" htmlFor="s-rfc" error={err("rfc")}>
          <Input {...bind("rfc")} maxLength={13} autoCapitalize="characters" autoCorrect="off" spellCheck={false} />
        </Field>
        <Field label="CURP" htmlFor="s-curp" error={err("curp")} hint="Solo personas físicas">
          <Input {...bind("curp")} maxLength={18} autoCapitalize="characters" autoCorrect="off" spellCheck={false} />
        </Field>
      </Section>

      <Section title="Contacto">
        <Field label="Persona de contacto" htmlFor="s-contactName" error={err("contactName")}>
          <Input {...bind("contactName")} maxLength={120} autoComplete="off" />
        </Field>
        <Field label="Correo" htmlFor="s-email" error={err("email")}>
          <Input {...bind("email")} type="email" inputMode="email" maxLength={120} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        </Field>
        <Field label="Teléfono" htmlFor="s-phone" error={err("phone")}>
          <Input {...bind("phone")} type="tel" inputMode="tel" maxLength={60} />
        </Field>
        <Field label="Celular" htmlFor="s-mobile" error={err("mobile")}>
          <Input {...bind("mobile")} type="tel" inputMode="tel" maxLength={30} />
        </Field>
      </Section>

      <Section title="Dirección">
        <Field label="Calle" htmlFor="s-street" error={err("street")} className="sm:col-span-2">
          <Input {...bind("street")} maxLength={160} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Núm. exterior" htmlFor="s-extNumber" error={err("extNumber")}>
            <Input {...bind("extNumber")} maxLength={20} />
          </Field>
          <Field label="Núm. interior" htmlFor="s-intNumber" error={err("intNumber")}>
            <Input {...bind("intNumber")} maxLength={20} />
          </Field>
        </div>
        <Field label="Colonia" htmlFor="s-neighborhood" error={err("neighborhood")}>
          <Input {...bind("neighborhood")} maxLength={120} />
        </Field>
        <Field label="Ciudad o municipio" htmlFor="s-city" error={err("city")}>
          <Input {...bind("city")} maxLength={120} />
        </Field>
        <Field label="Estado" htmlFor="s-state" error={err("state")}>
          <Input {...bind("state")} maxLength={80} />
        </Field>
        <Field label="Código postal" htmlFor="s-postalCode" error={err("postalCode")}>
          <Input {...bind("postalCode")} inputMode="numeric" maxLength={10} />
        </Field>
        <Field label="País" htmlFor="s-country" error={err("country")}>
          <Input {...bind("country")} maxLength={60} />
        </Field>
      </Section>

      <Card className="p-4 sm:p-6">
        <Field label="Observaciones" htmlFor="s-notes" error={err("notes")}>
          <Textarea {...bind("notes")} maxLength={1000} />
        </Field>
      </Card>

      {error && <p className="text-[15px] text-red-600">{error}</p>}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
        {supplier && (
          <Button
            variant={supplier.active ? "danger-ghost" : "secondary"}
            size="lg"
            className="sm:mr-auto"
            loading={toggling}
            disabled={saving}
            onClick={() => (supplier.active ? setConfirm(true) : toggleActive())}
          >
            {supplier.active ? <Archive /> : <RotateCcw />} {supplier.active ? "Archivar" : "Restaurar"}
          </Button>
        )}
        <Button type="submit" variant="brand" size="lg" loading={saving} disabled={toggling} className="sm:ml-auto sm:min-w-48">
          {supplier ? "Guardar cambios" : "Crear proveedor"}
        </Button>
      </div>

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={toggleActive}
        loading={toggling}
        tone="danger"
        title={`¿Archivar ${supplier?.name ?? "proveedor"}?`}
        description="Dejará de aparecer en los formularios. Los registros anteriores no cambian y puedes restaurarlo cuando quieras."
        confirmLabel="Archivar"
      />
    </form>
  );
}
