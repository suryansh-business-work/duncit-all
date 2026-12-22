# Duncit Engagement console (`engagement-portal`)

`engagement.duncit.com` (prod) · `staging.engagement.duncit.com` (staging) · dev port **2053**.

Every onboarded host, venue, club admin and Partner Brand (the partners-app brand, not ecomm.duncit.com), how
engaged each one is, and the tools to bring the quiet ones back. Built on the shared shell (`mountWelcomePortal`).

- **Dashboard** (`/`): `DuncitDashboard` with number tiles (partners, inactive, never called, open tickets, one
  per kind) and two charts, partners by kind and pods by kind. No account card. Refresh works the numbers out now.
- **Partners** (`/partners`): one `@duncit/table` with a tab per kind (`?kind=`), an inactive-only switch
  (`?inactive=1`), a filter on every column (last activity, last click, pods, units sold, calls, tickets...) and
  red rows for partners with no activity in the inactive window. Select rows to send them to a fixed Marketing
  audience. A row opens the partner drawer (`?partner=<id>&detail=`): overview, pods or sales, clickstream, logs and
  issues, and calls (call through the recorded bridge, or log a call by hand).
- **Settings** (`/settings`): the inactive window (1 to 365 days, default 30) and whether inactive rows turn red.

The numbers come from the `engagement_partners` snapshot on the server
(`server/src/modules/engagement/partnerEngagement`), rebuilt every 30 minutes and on Refresh, so the table can
filter and sort on every metric. Forms use `@duncit/forms` (`engagement-partner` schemas); copy is `engagement.*`.

## Access

`VITE_REQUIRED_ROLES` (default `ENGAGEMENT_MANAGER`; SUPER_ADMIN always passes) gates the console. The
server's `PORTAL_ROLE_REQUIREMENTS.engagement` decides. Grant the role in Admin › Portal Access.

## MCP

The `engagement` connector (category `partner-engagement`) carries every operation this console sends, under the
same role check. Starting a call (`startEngagementCall`) asks for confirmation. `portal-parity.unit.test.ts` keeps
the console and the connector in step.

## Scripts

```bash
pnpm --filter engagement-portal dev            # http://localhost:2053, API at localhost:2001
pnpm --filter engagement-portal test:unit
pnpm --filter engagement-portal test:coverage  # 100% on every metric
```
