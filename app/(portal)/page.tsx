import { Apple, ChevronRight, ClipboardList, LayoutGrid, Truck, Users } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { getAccessibleModules, requireUser } from "@/lib/dal";
import { loadForms } from "@/lib/explorer";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/card";

/** Inicio: solo las páginas principales, en tarjetas grandes (≤ 2 toques a cualquier cosa). */
export default async function HomePage() {
  const user = await requireUser();
  const modules = await getAccessibleModules(user);
  const forms = await loadForms(user, modules);
  const firstName = user.name.split(" ")[0];

  // Administración (admin) o solo los catálogos que esta persona gestiona. null = no se muestra.
  const [users, products, suppliers] = await Promise.all([
    user.isAdmin ? prisma.user.count({ where: { OR: [{ banned: false }, { banned: null }] } }) : null,
    user.canManageProducts ? prisma.product.count({ where: { active: true } }) : null,
    user.canManageSuppliers ? prisma.supplier.count({ where: { active: true } }) : null,
  ]);

  return (
    <>
      <PageHeader eyebrow="Sistema de gestión de calidad · FSSC 22000" title={`Hola, ${firstName}`} />

      <ul className="grid gap-4 sm:grid-cols-2">
        <HomeCard
          href="/formularios"
          icon={<ClipboardList />}
          title="Formularios"
          description="Llena un registro nuevo (entradas, revisiones…) o consulta los anteriores."
          meta={plural(forms.length, "formulario", "formularios")}
          tone="brand"
        />
        <HomeCard
          href="/modulos"
          icon={<LayoutGrid />}
          title="Módulos"
          description="Los módulos del sistema y sus documentos. Busca por número, nombre o código."
          meta={plural(modules.length, "módulo", "módulos")}
        />
      </ul>

      {(users !== null || products !== null || suppliers !== null) && (
        <section aria-labelledby="admin-h" className="mt-8">
          <h2 id="admin-h" className="mb-3 px-1 text-[15px] font-semibold text-ink-2">
            {user.isAdmin ? "Administración" : "Catálogos"}
          </h2>
          <ul className={cn("grid gap-4", user.isAdmin ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
            {users !== null && (
              <HomeCard
                href="/admin/usuarios"
                icon={<Users />}
                title="Usuarios y permisos"
                description="Altas, contraseñas y acceso a cada módulo."
                meta={plural(users, "usuario activo", "usuarios activos")}
                size="sm"
              />
            )}
            {products !== null && (
              <HomeCard
                href="/admin/productos"
                icon={<Apple />}
                title="Productos"
                description="Catálogo de los formularios: nombres, códigos y fotos."
                meta={plural(products, "producto", "productos")}
                size="sm"
              />
            )}
            {suppliers !== null && (
              <HomeCard
                href="/admin/proveedores"
                icon={<Truck />}
                title="Proveedores"
                description="Datos de contacto, RFC y dirección."
                meta={plural(suppliers, "proveedor", "proveedores")}
                size="sm"
              />
            )}
          </ul>
        </section>
      )}
    </>
  );
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("es-MX")} ${n === 1 ? one : many}`;

function HomeCard({
  href,
  icon,
  title,
  description,
  meta,
  tone = "plain",
  size = "lg",
}: {
  href: string;
  icon: ReactNode;
  title: string;
  description: string;
  meta: string;
  tone?: "brand" | "plain";
  size?: "lg" | "sm";
}) {
  return (
    <li>
      <Link
        href={href}
        className={
          "lift chrome group relative flex h-full rounded-[var(--radius-card)] bg-surface p-5 ring-1 ring-ink/[0.09] shadow-[0_1px_2px_rgb(0_0_0/0.05),0_6px_16px_-10px_rgb(0_0_0/0.18)] hover:ring-ink/20 sm:p-6 " +
          // Tarjetas chicas (admin): icono arriba y texto abajo, para caber de 3 en fila.
          (size === "lg" ? "items-start gap-4" : "items-start gap-4 sm:flex-col sm:gap-3")
        }
      >
        <span
          className={
            (size === "lg" ? "size-16 rounded-2xl [&_svg]:size-8 " : "size-12 rounded-xl [&_svg]:size-6 ") +
            "grid shrink-0 place-items-center " +
            (tone === "brand" ? "bg-brand-500 text-white" : "bg-brand-50 text-brand-600 ring-1 ring-brand-200/70")
          }
        >
          {icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className={(size === "lg" ? "text-[22px] " : "text-lg ") + "block leading-tight font-semibold tracking-[-0.01em]"}>{title}</span>
          <span className="mt-1 block text-[15px] text-ink-2">{description}</span>
          <span className="mt-2 block text-[13px] font-medium text-ink-3 tabular-nums">{meta}</span>
        </span>
        <ChevronRight
          className={
            "size-6 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none " +
            (size === "lg" ? "mt-1" : "mt-1 sm:absolute sm:top-6 sm:right-5 sm:mt-0")
          }
        />
      </Link>
    </li>
  );
}
