# Duncit Learning console (`learning-portal`)

`learning.duncit.com` (prod) · `staging.learning.duncit.com` (staging) · dev port **2054**.

The staff training videos of every console a person works in, with progress on everything. One card per UNIQUE
video (the EN and HI recordings of a video are one video; the EN | HI toggle picks the recording).

| Route | Screen |
| --- | --- |
| `/` | Dashboard: completion ring, hours, streak, per-console and per-playlist bars, minutes per day (7/30/90 days), continue watching, recently completed, compare with your colleagues |
| `/p/:portal` | A console: tabs **Videos** (a section per playlist with its own address, progress and check marks, search) and **Compare** (your bar against your colleagues') |
| `/p/:portal/list/:slug` | One playlist |
| `/watch/:id?t=&list=&c=` | The shared player + a sticky playlist column with its own scroll (desktop) or Playlist / Comments / Ask AI tabs under it (phone, tablet); views, likes, comments, like / save / share / download, copy-able video and playlist addresses |
| `/team`, `/team/:userId` | Managers only (SUPER_ADMIN, LEARNING_MANAGER): everyone's progress with portal and date filters; one person's report with daily chart, per-video table and plain notes |
| `/settings/uploads` | Managers only: video uploads (see `src/pages/uploads`) |
| `/learn/:portal` | Old bookmark: redirects to `/p/:portal` |

The Ask AI button (bottom right of every page) and the Ask AI tab come from `@duncit/shell`'s `learning-ask`.

Managers (Super Admin, Learning manager) also get an **Add upload** button in the header of every page except `/settings/uploads`. It opens the lazy-loaded upload dialog filed under the console and playlist of the open page (`/p/:portal`, `/p/:portal/list/:slug` and `/watch/:id` each tell the shell what they show through `useRegisterUploadDefaults`), and refreshes the lists on show once the video is saved.

Copy is `learning.*` (`packages/i18n/src/bundles/learning.ts`) plus the player's `mweb.tutorials.*`, compiled in as
the fallback (`src/i18n.ts`); server translations win. Every routed page sits in the shell's page error boundary.

## Access

`VITE_REQUIRED_ROLES` (default: `LEARNING_MANAGER` and the staff roles of every console with training here — see
`STAFF_LEARNING_ROLES` in `src/config/app-config.ts`; SUPER_ADMIN always passes) gates the console. The server's
`PORTAL_ROLE_REQUIREMENTS.learning` decides who signs in, and `tutorial.audience.ts` which portals each person sees.

## MCP

The `learning` connector covers what these screens send: `staffLearningPortals`, `staffLearnings`, `myLearningDashboard`, `learningColleagues`, `learningTeamOverview`, `learningUserReport`, and the player's
`videoCaptions`, `recordTutorialPlay` and `markTutorialWatched` (`packages/shell/src/learning-player`).

## Scripts

```bash
pnpm --filter learning-portal dev            # http://localhost:2054, API at localhost:2001
pnpm --filter learning-portal test:unit
pnpm --filter learning-portal test:coverage  # 100% on every metric
```
