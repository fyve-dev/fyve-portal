"use client";

import { clientErrorMessage, ShownError } from "@/lib/client-errors";
import { Archive, Camera, ImageOff, PackageSearch, Plus, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDeferredValue, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { createProduct, setProductActive, setProductPhoto, updateProduct } from "@/lib/catalog-actions";
import { compareCodes } from "@/lib/entries";
import { normalize } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { SearchBar } from "@/components/ui/search-bar";
import { SegmentedControl } from "@/components/ui/segmented";
import { ProductThumb } from "./product-thumb";
import { uploadProductPhoto } from "./upload-photo";

export type AdminProduct = {
  id: string;
  code: string;
  name: string;
  photoUrl: string | null;
  active: boolean;
  updatedAt: string;
  entryCount: number;
};

type Tab = "active" | "archived";
const RENDER_LIMIT = 120;

export function ProductAdmin({ products }: { products: AdminProduct[] }) {
  const [tab, setTab] = useState<Tab>("active");
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query);
  // El último producto abierto se conserva al cerrar, para que el diálogo salga animado.
  const [editing, setEditing] = useState<AdminProduct | "new" | null>(null);
  const [open, setOpen] = useState(false);
  const [dialogKey, setDialogKey] = useState(0);
  const openDialog = (p: AdminProduct | "new") => {
    setEditing(p);
    setOpen(true);
    setDialogKey((k) => k + 1);
  };

  const counts = useMemo(
    () => ({ active: products.filter((p) => p.active).length, archived: products.filter((p) => !p.active).length }),
    [products],
  );

  const filtered = useMemo(() => {
    const nq = normalize(q.trim());
    return products
      .filter((p) => p.active === (tab === "active"))
      .filter((p) => !nq || p.code.toLowerCase() === nq || normalize(`${p.code} ${p.name}`).includes(nq))
      .sort((a, b) => {
        // Coincidencia exacta de código primero; luego A–Z.
        if (nq && a.code.toLowerCase() === nq) return -1;
        if (nq && b.code.toLowerCase() === nq) return 1;
        return a.name.localeCompare(b.name, "es") || compareCodes(a.code, b.code);
      });
  }, [products, tab, q]);

  // Mantiene el diálogo al día cuando la lista se refresca tras guardar.
  const current = editing && editing !== "new" ? (products.find((p) => p.id === editing.id) ?? editing) : editing;

  return (
    <>
      <div className="mb-4 grid gap-3">
        <SearchBar
          value={query}
          onChange={setQuery}
          placeholder="Buscar por nombre o código"
          aria-label="Buscar productos"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            aria-label="Estado"
            value={tab}
            onChange={setTab}
            options={[
              { value: "active", label: `Activos (${counts.active})` },
              { value: "archived", label: `Archivados (${counts.archived})` },
            ]}
          />
          <Button variant="brand" onClick={() => openDialog("new")}>
            <Plus /> Nuevo producto
          </Button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState icon={<PackageSearch />} title={q ? "Sin resultados" : tab === "active" ? "Sin productos" : "No hay productos archivados"}>
            {q && "Prueba con otro nombre o código."}
          </EmptyState>
        </Card>
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {filtered.slice(0, RENDER_LIMIT).map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => openDialog(p)}
                  className="pressable flex h-full w-full flex-col items-center gap-2 rounded-2xl bg-surface p-3 text-center shadow-[var(--shadow-card)] ring-1 ring-line/70 hover:ring-ink/20 sm:p-4"
                >
                  <ProductThumb product={p} className="aspect-square w-full max-w-28 text-2xl" />
                  <span className="line-clamp-2 text-[15px] leading-snug font-medium">{p.name}</span>
                  <span className="text-[13px] text-ink-3 tabular-nums">Código: {p.code}</span>
                </button>
              </li>
            ))}
          </ul>
          {filtered.length > RENDER_LIMIT && (
            <p className="mt-4 text-center text-[15px] text-ink-3">
              Mostrando {RENDER_LIMIT} de {filtered.length}. Escribe en el buscador para encontrar el resto.
            </p>
          )}
        </>
      )}

      <ProductDialog key={dialogKey} product={current} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function ProductDialog({ product, open, onClose }: { product: AdminProduct | "new" | null; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const isNew = product === "new";
  const p = product && product !== "new" ? product : null;
  const [code, setCode] = useState(p?.code ?? "");
  const [name, setName] = useState(p?.name ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const busy = saving || photoBusy || archiving;

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = isNew ? await createProduct({ code, name }) : await updateProduct({ id: p!.id, code, name });
      if (!res.ok) return setError(res.error);
      toast.success(isNew ? "Producto creado" : "Cambios guardados");
      router.refresh();
      onClose();
    } catch {
      toast.error("No se pudo guardar el producto. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  const changePhoto = async (file: File) => {
    if (!p) return;
    setPhotoBusy(true);
    try {
      const url = await uploadProductPhoto(file, p.code);
      const res = await setProductPhoto({ id: p.id, url });
      if (!res.ok) throw new ShownError(res.error);
      toast.success("Foto actualizada");
      router.refresh();
    } catch (e) {
      toast.error(clientErrorMessage(e, "No se pudo subir la foto. Intenta de nuevo."));
    } finally {
      setPhotoBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const removePhoto = async () => {
    if (!p) return;
    setPhotoBusy(true);
    try {
      const res = await setProductPhoto({ id: p.id, url: null });
      if (!res.ok) return toast.error(res.error);
      toast.success("Foto quitada");
      router.refresh();
    } catch {
      toast.error("No se pudo quitar la foto. Intenta de nuevo.");
    } finally {
      setPhotoBusy(false);
    }
  };

  const toggleActive = async () => {
    if (!p) return;
    setArchiving(true);
    try {
      const res = await setProductActive({ id: p.id, active: !p.active });
      setConfirmArchive(false);
      if (!res.ok) return toast.error(res.error);
      toast.success(p.active ? "Producto archivado" : "Producto restaurado");
      router.refresh();
      onClose();
    } catch {
      toast.error("No se pudo cambiar el estado del producto. Intenta de nuevo.");
    } finally {
      setArchiving(false);
    }
  };

  return (
    <>
      <Dialog
        open={open && product != null && !confirmArchive}
        onClose={onClose}
        dismissible={!busy}
        title={isNew ? "Nuevo producto" : p?.name}
        description={p && !p.active ? "Archivado: no aparece en los formularios." : undefined}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
          className="grid gap-5"
        >
          {p && (
            <div className="flex items-center gap-4">
              <ProductThumb product={p} sizes="96px" className="size-24 shrink-0 text-3xl" />
              <div className="flex flex-wrap gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  tabIndex={-1}
                  onChange={(e) => e.target.files?.[0] && changePhoto(e.target.files[0])}
                />
                <Button variant="secondary" loading={photoBusy} onClick={() => fileRef.current?.click()}>
                  <Camera /> {p.photoUrl ? "Cambiar foto" : "Agregar foto"}
                </Button>
                {p.photoUrl && (
                  <Button variant="danger-ghost" disabled={photoBusy} onClick={removePhoto}>
                    <ImageOff /> Quitar
                  </Button>
                )}
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
            <Field label="Código" htmlFor="p-code">
              <Input
                id="p-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                required
                maxLength={16}
              />
            </Field>
            <Field label="Nombre" htmlFor="p-name">
              <Input id="p-name" value={name} onChange={(e) => setName(e.target.value)} autoCapitalize="characters" required maxLength={120} />
            </Field>
          </div>
          {p && p.entryCount > 0 && (
            <p className="-mt-2 text-sm text-ink-3">
              Tiene {p.entryCount} {p.entryCount === 1 ? "entrada registrada" : "entradas registradas"}; los registros anteriores conservan el nombre con el que se capturaron.
            </p>
          )}
          {error && <p className="text-[15px] text-red-600">{error}</p>}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
            {p && (
              <Button
                variant={p.active ? "danger-ghost" : "secondary"}
                disabled={busy}
                onClick={() => (p.active ? setConfirmArchive(true) : toggleActive())}
                loading={archiving}
                className="sm:mr-auto"
              >
                {p.active ? <Archive /> : <RotateCcw />} {p.active ? "Archivar" : "Restaurar"}
              </Button>
            )}
            <Button variant="secondary" onClick={onClose} disabled={busy}>
              Cancelar
            </Button>
            <Button type="submit" variant="brand" loading={saving} disabled={busy && !saving}>
              {isNew ? "Crear producto" : "Guardar"}
            </Button>
          </div>
        </form>
      </Dialog>
      <ConfirmDialog
        open={confirmArchive}
        onClose={() => setConfirmArchive(false)}
        onConfirm={toggleActive}
        loading={archiving}
        tone="danger"
        title={`¿Archivar ${p?.name ?? "producto"}?`}
        description="Dejará de aparecer en los formularios. Los registros anteriores no cambian y puedes restaurarlo cuando quieras."
        confirmLabel="Archivar"
      />
    </>
  );
}
