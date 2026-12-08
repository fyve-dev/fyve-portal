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
- UI: follow the `/apple-design` skill. Use primitives in `components/ui/*`; tokens in `app/globals.css` (`brand-*`, `ink`, `ink-2`, `ink-3`, `line`, `canvas`, `surface`).

## Domain model
- 20 numbered **modules** (`lib/modules.ts`, seeded) — keep the numbering "01".."20".
- Roles: `admin` (sees everything, manages users) and `employee`. Employees get per-module rights in `ModuleAccess`: `canView`, `canUploadDocs`, `canSubmitForms`, `canSignAsInspector`, `canApprove` (Director General).
- Auth: Better Auth (`lib/auth.ts`) with `username` + `admin` plugins, **username + password**, no public sign-up. Usernames: `[a-z0-9._]{3,32}` (the plugin rejects hyphens). Email is a placeholder `<username>@usuarios.fyve.local`. "Deactivate" = `banned: true` + delete sessions. User admin is done with Prisma directly in `lib/users-actions.ts`.
- **Documents** (`Document` + `DocumentVersion`): versioned files in Vercel Blob. Browser uploads go directly to Blob (`components/documents/upload.ts` → `/api/blob/upload` issues tokens after a permission check), then a server action records the version. Downloads always go through `/api/files/[versionId]` (permission check). The Blob store is currently **public**; set `NEXT_PUBLIC_BLOB_ACCESS=private` after switching to a private store.
- **Forms (registros)** — coming next: defined in code (typed config + generic renderer), folio counters, drawn signatures (signature_pad → Blob), records table with filters, print view, Excel export. Priorities come from the client's PDF: "+" = FCAL-03, FCAL-02, FCAL-01, FCAL-14/15/16; "++" = FCAL-27, FCAL-05, FCAL-07, FMTTO-03; "+++" = the rest.

## Useful commands
- `npm run dev` · `npm run lint` · `npx tsc --noEmit`
- `npm run db:seed` (modules + first admin from `SEED_ADMIN_USERNAME` / `SEED_ADMIN_PASSWORD`)
- `npm run db:studio`
