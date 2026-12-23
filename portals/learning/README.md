# Duncit Learning console (`learning-portal`)

`learning.duncit.com` (prod) · `staging.learning.duncit.com` (staging) · dev port **2054**.

The staff training videos of every console a person works in, on the shared shell (`mountWelcomePortal`).

- **Dashboard** (`/`): a card per staff portal the person may watch (`staffLearningPortals`), with its video count.
- **A portal's training** (`/learn/:portal`): a search, a tab per playlist (`?playlist=`), and the shared
  Learning player from `@duncit/shell` (subtitles, speed, EN / HI audio, chapters, keyboard) beside the
  playlist, with watched marks and "Show more" paging (`staffLearnings`).

Copy is `learning.*` (`packages/i18n/src/bundles/learning.ts`) plus the player's `mweb.tutorials.*`, compiled in as
the fallback (`src/i18n.ts`); server translations win. Every routed page sits in the shell's page error boundary.

## Access

`VITE_REQUIRED_ROLES` (default: `LEARNING_MANAGER` and the staff roles of every console with training here — see
`STAFF_LEARNING_ROLES` in `src/config/app-config.ts`; SUPER_ADMIN always passes) gates the console. The server's
`PORTAL_ROLE_REQUIREMENTS.learning` decides who signs in, and `tutorial.audience.ts` which portals each person sees.

## MCP

The `learning` connector covers what these screens send: `staffLearningPortals`, `staffLearnings`, and the player's
`videoCaptions`, `recordTutorialPlay` and `markTutorialWatched` (`packages/shell/src/learning-player`).

## Scripts

```bash
pnpm --filter learning-portal dev            # http://localhost:2054, API at localhost:2001
pnpm --filter learning-portal test:unit
pnpm --filter learning-portal test:coverage  # 100% on every metric
```
