# Website Campaigns and Website Occasions

Two systems that let the marketing team put things on the four Duncit websites without a deploy.

| | Website Campaigns | Website Occasions |
|---|---|---|
| For | promotions and conversions | festivals and celebrations |
| Console | Marketing › Campaigns › Website Campaigns (`/campaigns/website`) | Marketing › Occasions › Website Occasions (`/occasions/website`) |
| Collection | `website_campaigns` | `website_occasions` |
| Components | 13 (`wx.registry.campaign.ts`) | 23 (`wx.registry.occasion.ts`) |
| Dates | one window, or no end | once, every year, or a list of dates for a festival that moves |
| Own extras | A/B test, lead forms, conversions | per-component switches, on/off, theme and logo |

App Occasions (the looks the apps wear, `occasion_themes`) are a third thing and did not change. Only their address did:
`/occasions/app`, and `/occasions` still lands there.

## Where things are

| Part | Place |
|---|---|
| Server | `server/src/modules/crm/marketing/websiteExperience/` (`shared`, `campaigns`, `occasions`) |
| What a website reads | `GET /wx/config`, `GET /wx/landing`, `POST /wx/preview` (`shared/wx.router.ts`) |
| Renderer | `packages/brand/src/experience/`, mounted by `SiteExperience.astro` |
| Slots | `<ExperienceSlot name="…">` in each website; the list is `shared/wx.sites.ts` |
| Console | `portals/marketing/src/pages/website-campaigns`, `website-occasions`, `website-experience` |
| MCP | tools from the SDL, `mcp/catalog/docs/website-experience.docs.ts`, `mcp/server/website-experience-rules.ts` |

## One registry

A component is described once, on the server: where it goes, how it takes space, what it competes with, which values it
takes and when each is asked for. The console builds its form from it (`websiteExperienceComponents`), the validator holds
values to it, the websites are sent the layer and the group of each item, and the MCP tools take their descriptions from it.
`wx.registry.unit.test.ts` fails when the SDL, the registry and the websites' slots differ.

## Lifecycle

A record has a working copy (`content`) and a live copy (`live`). Saving changes the first; publishing copies it to the
second. Every save makes a version, and a version can be brought back. A person's decision is the `state` (DRAFT, LIVE,
PAUSED, ARCHIVED); the status people see is that and the clock (`wx.schedule.ts`), so nothing has to run for a campaign to
start or an occasion to end. Every change sends `expected_version` and is refused with `VERSION_CONFLICT` when somebody
saved in between.

## Who wins

Two components that want one place (the bar above the header, the opening banner, the bottom bar, the dialog, a corner) are
a conflict. Campaigns come before occasions, then the higher priority, then the later start. Conflicts are listed before
publishing and accepted by a person; two full-screen takeovers with one priority are always refused.

## What a visitor's browser does

Reads the configuration of its page, draws what it may show, and takes it away at its end. Only an answer of 200 changes
anything: with the API down the website is exactly as it was built. Frequency, dismissals and the A/B variant live in the
browser; what is sent back are counters, and only when the visitor allowed analytics. Emergency switches reach every
website within about half a minute (5 s on the server, at most 20 s in a cache).

## Preview

The console shows the real website in a frame. The link carries a signed token (`wx_preview`, 20 minutes, one website).
Only a request with that parameter may be framed, and only by the Marketing console; it is `noindex`, sends no figures and
stores nothing. Unsaved work goes to the frame by `postMessage`, checked by origin on both sides.

## Permissions

`wx.access.ts`. Viewing, creating, editing and analytics: SUPER_ADMIN, CITY_ADMIN, MARKETING_MANAGER, MARKETING_EDITOR.
Publishing (and pausing, archiving, rolling back, picking a winner): the same without MARKETING_EDITOR. The emergency
switches and the safeguards: SUPER_ADMIN, MARKETING_MANAGER. Lead contacts are masked unless the person reads the CRM.

## Deploying

1. The server: new collections and indexes are made by Mongoose; nothing existing changes. `EARNWITH_URL`, `ADS_SITE_URL`
   and `PARTNERS_SITE_URL` are written by `deploy.yml`; the defaults are production's.
2. The four websites (their images carry the renderer and the slots) and the Marketing console, in any order: a website
   without the renderer shows nothing new, and a console without the server's part gets an error on these pages only.
3. Publish nothing until a draft was previewed on each website.

## Rolling back

- Something looks wrong on a website: turn the emergency switch off (Marketing › Website Campaigns or Website Occasions).
  Nothing is unpublished and no deploy is needed.
- One record: pause it, or bring an earlier version back.
- The code: redeploy the previous images. The collections are only read by this feature, so they can stay.
