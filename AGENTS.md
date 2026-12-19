<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

---

# FYVE Portal — project context

Internal quality-management portal for **Frutas y Verduras Exclusivas (FYVE)**, a produce distributor in the Mercado de Abastos, Monterrey. Goal: replace paper/Drive/Excel and support **FSSC 22000** certification. UI language: **Spanish (es-MX)**. Public landing site lives in `../fyve-web` (brand reference only).

## Rules
- Run `nvm use 22` before any node/npm/npx command.
- **Prisma v6** (not 7). Schema changes: edit `prisma/schema.prisma` → `npx prisma migrate dev --name <change>`. `npm run build` runs `prisma migrate deploy` first.
- `cacheComponents` is **off** on purpose (every page depends on the session). Don't re-enable without reworking Suspense boundaries.
- Middleware is `proxy.ts` (Next 16). It only does an optimistic cookie check; real auth lives in `lib/dal.ts`.
- Every server action / route handler must check permissions server-side (`requireUser`, `requireAdmin`, `requireModule`, `getModulePerms`) and validate input with zod.
- Every mutation writes an `AuditLog` row via `lib/audit.ts` (inside the same transaction). Never hard-delete records or document versions — auditors need history.
- UI: follow the `/apple-design` skill **and the iPad-first rules below**. Use primitives in `components/ui/*`; tokens in `app/globals.css` (`brand-*`, `ink`, `ink-2`, `ink-3`, `line`, `canvas`, `surface`).

## iPad-first UX (client requirement — applies to every screen)
Employees use the portal mostly **on an iPad** (portrait and landscape, touch, often on the warehouse floor). The client wants the easiest, fastest possible flow. Desktop must keep working, but **design for the finger first**.
- **Touch targets ≥ 44 px** (`Button` md = 44, lg = 56; inputs 48). Primary actions 48–56 px. ≥ 8 px between targets. Never ship a tappable thing smaller than 44 px (icon buttons use `size="icon"`).
- **Type**: body 17 px. Inputs ≥ 16 px (smaller makes iOS Safari zoom in). Nothing smaller than 13 px.
- **Sidebar** (`components/shell/*`): just Inicio · Formularios (`/formularios`) · Módulos (`/modulos`) + Administración; the lists live on those pages (loaders in `lib/explorer.ts`), not in the sidebar. On `lg` it collapses to an icon rail (cookie `fyve-sidebar`, read in `app/(portal)/layout.tsx`); style collapsed state with `RAIL` classes from `components/shell/rail.ts`, never from a `"use client"` module.
- **Big icons, few taps**: every module has an icon (`lib/module-icons.ts`); Home is a launcher: big cards for Formularios and Módulos (+ admin cards for Usuarios, Productos, Proveedores; employees see only the catalogs they manage). Any module ≤ 2 taps from Home. Every sub-page uses `PageHeader backHref` (big back pill).
- **No hover-only affordances** — hover is a bonus; anything important is visible without it. Press feedback on pointer-down (`.pressable`), spinner on every async action.
- **Search everywhere it helps**: instant, accent-insensitive (`normalize` in `lib/utils.ts`), match code + title. Global search (modules + documents) lives on `/modulos`.
- **Choosing values**: ≤ 5 options → `SegmentedControl` / big buttons (Sí/No, Cumple/No cumple), not dropdowns. Long lists/catalogs (> 7) → `SearchSelect` (searchable sheet). Native `<select>` only for short, rarely used admin options. **Entradas exception (client requirement):** Producto and Proveedor use a visible search bar above a scrollable card list, with frequent products / most-used suppliers first. Do not replace these two steps with a sheet or dropdown.
- **Forms (registros)** must fit one iPad screen **without scrolling**: split long formats into steps with a sticky bottom bar (Anterior · Siguiente · Guardar). Prefill everything known (date/time now, current user, shift, last-used values). Right keyboard: `inputMode="decimal"` for temperatures/ppm, `"numeric"` for quantities; `autoCapitalize="none" autoCorrect="off"` for codes/usernames. Signature pad full-width. Validate inline, next to the field. While saving, the whole form (header and step) is locked with `inert={saving}` and dimmed, so no edit is lost.
- **Spacing & responsiveness**: nothing touches the screen edge. Page gutters come from the portal layout (`px-5 sm:px-8 lg:px-10 xl:px-14`); cards use `p-4 sm:p-5` (or more), list rows `px-4 sm:px-5`, dialogs `p-5 sm:p-7`. No negative margins that pull content toward the edge. Every layout must work from 375 px (phone) through iPad portrait/landscape to desktop — wrap or stack instead of overflowing.
- **Safe areas & install**: add `env(safe-area-inset-*)` **on top of** normal padding (e.g. `pb-[calc(1rem+env(safe-area-inset-bottom))]`) or on a wrapper with no padding of its own — never a class that replaces the padding (env() is 0 on desktop → content glued to the edge). The app is installable to the Home Screen (`app/manifest.ts`, `appleWebApp`).
- Verify new UI at **820×1180** (iPad portrait) and **1180×820** (landscape).

## Domain model
- 20 numbered **modules** (`lib/modules.ts`, seeded) — keep the numbering "01".."20".
- **Folders inside a module** (`MODULE_SECTIONS` in `lib/modules.ts`; only 04 has them: 4.1 POES, 4.2 Químicos). Page: `/m/<module>/carpeta/<slug>`. Forms set `section` in the registry; documents store `Document.section` (null = "sin carpeta"). Folders only organize: permissions stay per module.
- Roles: `admin` (sees everything, manages users) and `employee`. Employees get independent Ver, Documentos and Formularios checkboxes (`lib/module-access.ts`). Selecting either write permission automatically enables Ver; disabling Ver clears both. `ModuleAccess` stores `canView`, `canUploadDocs`, `canSubmitForms`; `canSignAsInspector` / `canApprove` are retained as legacy data and never authorize actions. Only admins may annul records. Two per-user permissions live outside the modules: `User.canManageProducts` and `User.canManageSuppliers` (always true for admins), set in the same screen. They are Better Auth `additionalFields` and must keep `input: false`, or users could grant them to themselves.
- Auth: Better Auth (`lib/auth.ts`) with `username` + `admin` plugins, **username + password**, no public sign-up. Usernames: `[a-z0-9._]{3,32}` (the plugin rejects hyphens). Email is a placeholder `<username>@usuarios.fyve.local`. "Deactivate" = `banned: true` + delete sessions. User admin is done with Prisma directly in `lib/users-actions.ts`.
- **Documents** (`Document` + `DocumentVersion`): versioned files in Vercel Blob. Browser uploads go directly to Blob (`components/documents/upload.ts` → `/api/blob/upload` issues tokens after a permission check), then a server action records the version. Downloads always go through `/api/files/[versionId]` (permission check). The Blob store is currently **public**; set `NEXT_PUBLIC_BLOB_ACCESS=private` after switching to a private store.
- **Catalogs** (`Product`, `Supplier`): CRUD at `/admin/productos` and `/admin/proveedores` for admins and employees with that catalog permission, always checked with `requireCatalog("products" | "suppliers")` (add, edit, photos, archive, restore; `lib/catalog-actions.ts`, shared zod in `lib/catalog.ts`). "Eliminar" = archive (`active=false`); never delete. Initial data comes from the client's Excel files (not committed): `npm run db:import -- --products <xlsx> --suppliers <xlsx> [--dry-run]`. It's idempotent (upsert by code) and never touches photos or `active` on existing rows. Product photos upload straight to Blob (`kind: "product-photo"`, requires `canManageProducts`, shrunk in the browser) and render via `ProductThumb` / `productPhotoSrc`.
- **Forms (registros)**: declared per module in `lib/forms/registry.ts` and built in code under `/m/<module>/<slug>`. The first one is **Entradas** (module 05, FCAL-04 Venta general / FCAL-03 Food Service): an iPad wizard (`components/entries/*`), list, detail and void.
  - Model: `StockEntry`, with snapshots of product and supplier names. One product per record; "Agregar otro producto de esta factura" keeps the document.
  - Folio: per format, via `FolioCounter` (atomic `INSERT … ON CONFLICT`).
  - **Lote = product code + julian day of the entry date (3 digits)** (`buildLot`, e.g. product 276 on 8 Dec → `276-342`). Client confirmed this order (code first).
  - Failed quality checks require an observation and the record is flagged **No conforme**.
  - Records are never deleted: they are voided (`voidedAt`, admin only).
  - Numeric fields use the on-screen `NumericKeypad` (iPads have no numbers-only keyboard).
- **FCAL-02 Buenas prácticas del personal** (module 03, slug `buenas-practicas`): daily pre-operative check of workers (`HygieneCheck` + `HygieneCheckRow`, rules in `lib/hygiene.ts`, actions in `lib/hygiene-actions.ts`, UI in `components/hygiene/*`).
  - **One active record per day** (client confirmed): enforced in the create transaction with `pg_advisory_xact_lock` + lookup (Prisma 6 has no partial unique index). Single folio sequence `FCAL-02` (no NC split).
  - 7 criteria in the paper order; absent workers have no row. Any ✕ requires **observation and corrective/preventive action**; the record is flagged "con observaciones". Reincidence (same criterion in the last 30 days) is warned in the wizard.
  - Wizard: Asistencia (preselects the last record's attendance) → one worker per screen with "Cumple todo" → Excel-like summary grid. List has a "Semana" view that rebuilds the paper weekly sheet.
  - **Workers** (`Worker`): staff without portal accounts. Anyone with Formularios in module 03 (and admins) can add (also from inside the wizard), rename and "dar de baja" (`active=false`); never deleted. Page: `/m/<03>/buenas-practicas/trabajadores`.
- **FCAL-05 Temperaturas de cámaras frías y equipos** (module 06, slug `temperaturas`): two rounds a day (6:00 and 12:00) over 8 units in the Excel tab order: Cámaras 1–4, Refris 1–3, Congelador 1 (`COLD_UNITS` in `lib/temperatures.ts`; keys never change). Model `TempLog` + `TempReading` (unit name and limits are snapshotted), actions in `lib/temperatures-actions.ts`, UI in `components/temperatures/*`.
  - Limits (client confirmed): cámaras/refris **0–8 °C**, congelador **≤ −4 °C** (inclusive). Out of range or "fuera de servicio" ⇒ observation + corrective action required; the round is flagged "con desviaciones".
  - **One active round per (date, slot)**: `pg_advisory_xact_lock` + lookup, like FCAL-02. Single folio sequence `FCAL-05`. Backdating up to 31 days.
  - Wizard: one screen with the 8 tiles + `NumericKeypad` (`allowNegative` adds ±; congelador values start negative) → Desviaciones (only if any) → Resumen. Physical keyboard works too (digits, `-`, Enter). The keypad must never move between taps (fixed-height panel).
  - List has a "Mes" view that rebuilds the paper sheet: one chart per unit (paper scale, acceptable band) and a "Valores" day × 6/12 table with initials.
- **FCAL-27 Despacho de sustancias químicas** (module 04, folder 4.2, slug `quimicos`): entries and exits of cleaning chemicals with a running stock. Rules in `lib/chemicals.ts`, actions in `lib/chemicals-actions.ts`, UI in `components/chemicals/*`.
  - Model: `Chemical` (safety data from the client's FCAL-25 list), `UsageArea`, `ChemicalMovement` (`ENTRADA | SALIDA | AJUSTE`). Quantities are **integers in ml or g**; the UI converts L/kg. Single folio sequence `FCAL-27`.
  - **Stock is never stored**: `runningBalances` computes it from the non-voided movements; an `AJUSTE` (physical count, admin only, reason required) *sets* the balance.
  - **The balance can never go negative at any point in time** (client confirmed: block, don't warn). Applies to exits, backdated captures (31 days) and voids; checked under `pg_advisory_xact_lock` per chemical.
  - `workerId` = who did it, `recordedBy` = who captured it. `Worker` is shared with FCAL-02 and FCAL-14/15/16. Anyone with Formularios in module 04 manages chemicals, areas and workers (`/quimicos/catalogos`, also from inside the wizard).
  - Initial catalog: `npm run db:import -- --chemicals <FCAL-25.xlsx> [--dry-run]` (idempotent by name + brand).
- **FCAL-14 / 15 / 16 Checklist de limpieza** (module 06, slug `limpieza`): one form, three departments: Venta general = "Piso" (14), Food Service = "Sótano" (15), Administración (16). Rules in `lib/cleaning.ts`, reads in `lib/cleaning-data.ts`, actions in `lib/cleaning-actions.ts`, UI in `components/cleaning/*`.
  - Departments and areas are **static** (`DEPARTMENTS`, keys never change). The things to clean (`CleaningItem`: name + frequency) are edited by **admins only** at `/limpieza/actividades`; "quitar" = `active=false`. The initial list (from the Excel files) is inserted by the migration.
  - **One active record per (department, date)**: `pg_advisory_xact_lock` + lookup. One folio sequence per code. Backdating up to 31 days. Sundays can be captured but never count as missing.
  - Daily items must all be answered Sí/No; a No requires what happened + corrective action. Weekly / biweekly (1–15, 16–end) / monthly items are optional, only stored when done, and stay pending until done in their calendar period (`periodStatus`); "atrasada" = not done in the previous full period either. `trackedSince` resets when an item is added, restored or changes frequency, so it never starts overdue.
  - Who cleaned = one or more `Worker` (shared list), chosen in the last step, never preselected. Shown as a tap-to-select grid with search, like FCAL-02 attendance, not a `SearchSelect` (approved in the plan). `recordedBy` = the inspector.
  - If the list changes while someone fills the form, the action returns `stale` and the wizard refreshes without losing answers. Answers are tied to the item's name and frequency (`answerKey`): a renamed item must be confirmed again.
  - List has a "Hoy" strip and a "Mes" view that rebuilds the paper sheet (items × days + initials). Its rows are the list in force when each record was captured, rebuilt from the `cleaning_item.*` audit rows (`itemAt`): keep writing `before` with the old name/frequency/active on every change, and stamp records and changes with the time returned by `lockItems` (not `now()`).
- **FCAL-07 Cloro residual y pH en agua** (module 06, slug `cloro`): one water check a day. Model `WaterCheck` (limits and instrument are snapshotted), rules in `lib/water.ts`, actions in `lib/water-actions.ts`, UI in `components/water/*`.
  - Chlorine is one of the 6 kit levels (3, 1.5, 1, 0.5, 0.2, 0 ppm); acceptable **0.2–1.5 ppm**. pH is required (0–14, 2 decimals); acceptable **6.5–8.5** (usual drinking-water limit, the client has not confirmed it). Limits are inclusive.
  - Anything out of range requires one observation + corrective action for the whole check.
  - **One active record per day**: `pg_advisory_xact_lock` + lookup. Single folio sequence `FCAL-07`. Backdating up to 31 days.
  - Wizard: one screen (6 buttons + `NumericKeypad`) that saves directly when in range; a second step only to explain a deviation. List has a "Mes" view that rebuilds the paper sheet (1–16 / 17–31, levels × days, pH, initials).
- **FMTTO-03 Inspección diaria a equipos** (module 15, slug `inspeccion-equipos`): daily yes/no check that each piece of equipment works. Rules in `lib/equipment.ts`, reads in `lib/equipment-data.ts`, actions in `lib/equipment-actions.ts`, UI in `components/equipment/*`.
  - Sí = checked and works; No = checked and has a fault, which requires what happened + corrective action (client confirmed). The inspector is the logged-in user (`recordedBy`).
  - No areas. The list (`EquipmentItem`: name + frequency) is edited by **admins only** at `/inspeccion-equipos/equipos`; "quitar" = `active=false`. The migration inserts the initial list from the Excel.
  - Frequencies, periods and the past-list rebuild (`itemAt`) are shared with cleaning in `lib/frequency.ts`; the "qué pasó + acción" card is `components/ui/issue-note.tsx`. Same rules as cleaning for `lockItems` time, `before` in the audit rows, `stale` and `answerKey`.
  - Daily items must all be answered. Non-daily ones are optional and may be Sí or No; both count as reviewed, but a fault is offered again until a later Sí in the same period (`reviewStatus`).
  - **One active record per day**, single folio sequence `FMTTO-03`, backdating up to 31 days, Sundays never count as missing. Cumplimiento = working ÷ reviewed that day.
  - Wizard: one screen that saves directly when everything works; a second step only to explain faults. List has a "Mes" view that rebuilds the paper sheet.
- Still to do for forms: drawn signatures (signature_pad → Blob), print view, Excel export. Priorities from the client's PDF: "+" = FCAL-03, FCAL-02, FCAL-01, FCAL-14/15/16 (done); "++" = FCAL-27 (done), FCAL-05 (done), FCAL-07 (done), FMTTO-03 (done); "+++" = the rest.

## Useful commands
- `npm run dev` · `npm run lint` · `npx tsc --noEmit`
- `npm run db:import -- --products … --suppliers …` (catalogs from Excel)
- `npm run db:seed` (modules + first admin from `SEED_ADMIN_USERNAME` / `SEED_ADMIN_PASSWORD`)
- `npm run db:studio`
