# Duncit Uploads console (`uploads-portal`)

`uploads.duncit.com` (prod) · `staging.uploads.duncit.com` (staging) · dev port **2050**.

Every file uploaded anywhere on Duncit — images, videos, documents, reel exports, app builds — is
recorded on the server (`media_files` + `media_file_events`). This console reads those records.

| Route | Page |
| --- | --- |
| `/` | Dashboard: totals, ImageKit vs VPS, deletes, VPS disk, uploads/deletes/bytes per day, splits by kind, store, surface, source and AI audit risk, top uploaders. Window `?days=7\|30\|90`. SUPER_ADMIN: **Backfill from ImageKit**. |
| `/files` | One page, two views (`?view=table\|grid`): the server-side table (`uploadedFilesTable`) or the file manager (`uploadsBrowse`, `?path=`). Store filter `?store=ALL\|IMAGEKIT\|VPS` is shared. A row or card opens the details drawer: preview, every field, AI audit (Rescan), history, Delete (with a required reason). |
| `/upload` | Upload into a folder: drop files (progress, retry), create a one-time upload link (curl / scripts / MCP clients), or import a public https URL. Writers choose the store (Auto / VPS / ImageKit), Public or Private, and a description. Shows the VPS volume. |
| `/organizer` | Media Organizer — moved here from Tech › Database. |
| `/settings/portals`, `/settings/mobile`, `/settings/mweb` | Upload Settings — moved here from Admin. |
| `/login`, `/profile` | Shared shell pages. |

Files sent to the VPS (chosen, or over ImageKit's 20 MiB ceiling on Auto) are served at
`${serverUrl}/media/<name>`. Private ones live in a directory nginx does not serve (`VPS_PRIVATE_DIR`,
`/opt/duncit[-staging]/vps-private`) and open only through `uploadedFileAccessLink`, which signs a link for
ten minutes; private files on ImageKit use ImageKit's own signed links. Never sweep either directory.

## Access

`VITE_REQUIRED_ROLES` (default `UPLOADS_MANAGER,TECH_MANAGER`; SUPER_ADMIN always passes) gates the
console. Writes — delete, rescan, import, backfill, settings — are SUPER_ADMIN and UPLOADS_MANAGER only.
The server decides every read and write; the UI only hides what a role cannot do.

## Copy

Every string is a catalogue key: the `uploads` namespace (`packages/i18n/src/bundles/uploads.ts`), plus the
`admin.uploads.*` and `tech.mediaOrganizer.*` keys the moved screens kept — shipped together as
`UPLOADS_CONSOLE_CATALOGUE`.

## Scripts

```bash
pnpm --filter uploads-portal dev            # http://localhost:2050, API at localhost:2001
pnpm --filter uploads-portal test:unit
pnpm --filter uploads-portal test:coverage  # 85% floor on every metric
```
