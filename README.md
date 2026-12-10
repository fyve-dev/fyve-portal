This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## FYVE: permisos por módulo

Los administradores mantienen acceso completo. Para empleados, la tabla de módulos tiene tres casillas independientes:

- **Ver:** consultar documentos y registros, y descargar archivos.
- **Documentos:** subir, editar y versionar documentos.
- **Formularios:** llenar formularios, sin necesidad de permitir la gestión documental.

Seleccionar Documentos o Formularios activa Ver automáticamente. Desmarcar Ver desactiva ambos permisos. Los encabezados de columna permiten marcar o desmarcar todos los módulos con las mismas reglas.

Solo los administradores pueden anular registros. Inspector y Dirección ya no se asignan ni autorizan operaciones; sus columnas se conservan por compatibilidad e historial.

No hay cambio de esquema, migración ni actualización masiva. El servidor respeta los permisos independientes existentes. Cada guardado valida la matriz completa y conserva las columnas heredadas; revocar acceso no elimina filas. La auditoría comparte la transacción con los cambios.

```bash
nvm use 22
npm run test:permissions
npm run permissions:impact
```

Las pruebas usan autenticación y base de datos simuladas, sin navegador ni conexión a producción. El informe de impacto consulta la base configurada en `.env`, muestra conteos sin datos personales e incluye cuentas activas y desactivadas: accesos a formularios sin gestión documental y usuarios que pierden la facultad de anular Entradas del módulo 05.

Para verificar compilación sin ejecutar migraciones, usa `npx next build` después de `nvm use 22`. `npm run build` ejecuta `prisma migrate deploy` y puede aplicar otras migraciones pendientes. No uses `migrate dev`, reset ni seed contra producción.

Se puede revertir el código sin restaurar el esquema. Los permisos guardados permanecen en las tres columnas existentes y sus valores anteriores están en la auditoría. Revertir al modelo original de cinco permisos restablece también el comportamiento anterior de Dirección.

## Proveedores: nombre comercial y razón social

`Supplier.name` conserva los nombres existentes como nombre comercial obligatorio. `Supplier.legalName` guarda la razón social opcional (hasta 160 caracteres); para personas físicas puede contener el nombre completo con el que facturan. Un valor vacío explícito la borra; omitir el campo en una actualización conserva su valor. Las acciones registran ambos nombres en la auditoría dentro de la misma transacción.

El catálogo administrativo muestra y permite buscar ambos nombres. Entradas sigue usando el nombre comercial y sus registros históricos conservan sus snapshots. El Excel actual sigue interpretando `nom_prov` como nombre comercial y nunca sobrescribe una razón social guardada manualmente.

La migración `20261210074440_supplier_legal_name` solo agrega una columna nullable; no modifica filas existentes. Antes de desplegar, confirmar un respaldo recuperable y revisar `npx prisma migrate status`: `migrate deploy` aplica **todas** las migraciones pendientes. Aplicar el conjunto revisado con `npx prisma migrate deploy` antes de activar el código nuevo. El build de despliegue actual ya ejecuta ese comando; los builds de preview que compartan producción también pueden migrarla y deben evitarse hasta revisar el cambio. Para validar código sin migrar, usar `npx next build` directamente.

Generar o ensayar migraciones exclusivamente en PostgreSQL temporal, fijando **ambas** variables `DATABASE_URL` y `DATABASE_URL_UNPOOLED` a esa base. Nunca ejecutar `migrate dev`, reset, seed o `db push` contra producción. Verificar después del despliegue que los nombres comerciales se conservan y que ambos campos guardan correctamente. Para revertir la aplicación, conservar la columna nueva y sus datos: el código anterior es compatible con la columna adicional.

Pruebas sin conexión a base de datos: `npm run test:suppliers` (después de `nvm use 22`). Cubren validación, creación, edición, borrado explícito, compatibilidad con formularios anteriores, permisos, rollback de auditoría e importación Excel.
