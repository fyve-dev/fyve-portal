-- Permisos por usuario para gestionar los catálogos sin ser administrador.
ALTER TABLE "user" ADD COLUMN     "canManageProducts" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "canManageSuppliers" BOOLEAN NOT NULL DEFAULT false;
