# Google Analytics (Analytics › Google Analytics)

Two things about every Duncit website: the GA4 tag it loads, and the traffic
Google reports for it. Both moved here from the Tech console on 2026-12-01; the
old Tech address links to the new one.

| Page | Route | Read with |
|---|---|---|
| Insights | `/google-analytics?site=MAIN` | `entityAnalytics(entity: GOOGLE_ANALYTICS, site)` + `googleAnalyticsConnection` |
| Website tags | `/google-analytics/tags` | `googleAnalyticsSites`, `saveGoogleAnalyticsSite`, `deleteGoogleAnalyticsSite` |

The websites themselves read `googleAnalyticsTag(site)`, which is public.

## Setup for the insights (once, for every website)

1. Google Cloud: create a service account and enable the **Google Analytics
   Admin API** and the **Google Analytics Data API** on its project.
2. Tech › Environment Variables › **Google Analytics**: paste its JSON key and
   run *Test connection*. It lists every website the account can read.
3. Google Analytics › Admin › Property access management: add the account's
   email as a **Viewer** on each property.

Until then the page shows these steps, never zeros.

## How a number is read

- `googleAnalytics.gateway.ts`: the HTTP calls. A website only knows its
  measurement ID, and reports are asked of a numeric property, so the Admin API
  joins the two.
- `googleAnalytics.source.ts`: the key, the property behind a tag, and the
  answers kept in this process (reports 5 minutes, "now" 1 minute, the website
  list 10 minutes). Google meters reports per property.
- `analytics/entity/googleAnalytics.analytics.ts`: what is asked and what the
  rows become. Weeks and months are Google's own groups, so a person counts once
  in each. Tiles carry no goals: a goal belongs to a tile, not to a website.
- A mail or an alert that names no website reads `MAIN`.

## Access

`SUPER_ADMIN`, `ANALYTICS_MANAGER`; the tags also `TECH_MANAGER`. The key itself
is edited only in Tech, behind the emailed root-admin code, and never returned.
The same operations are MCP tools (category `analytics`).
