# Where Duncit searches, and what answers each search

Counted on 2026-12-28. The list of record types and fields is the code itself:
`server/src/services/search/search.registry.ts`. `node scripts/verify-search-registry.mjs` fails in CI
when a table searches a field that is not in it.

## How a search reaches OpenSearch

The server's searches are MongoDB filters with a case-insensitive text condition. One Mongoose plugin
(`search.plugin.ts`) finds those conditions in `find`, `countDocuments`, `distinct` and the first
`$match` of an aggregate, asks OpenSearch which ids match, and puts the ids in their place. The API,
the permissions in the rest of the filter, the sort and the paging do not change, so apps already
installed get the same answers from the same API.

| Surface | Reaches it through |
| --- | --- |
| Header search of every portal, and of the CRM app | `globalSearch` |
| Every server-backed portal table (about 355 screens) | `runTableQuery` |
| mWeb and native: header search, venues, hosts, pods, shop, library, Clubs tab | their own queries (`pods`, `clubs`, `venues`, …) |
| CRM portal and CRM app: leads, notes, calls, pickers | the lead and table queries |
| MCP tools and Ask Duncit | the same queries, as the signed-in person |

Near spellings, Hindi and Hinglish, and synonyms apply only to catalogue records (clubs, pods, venues,
products, brands, categories, locations, CRM business leads, FAQs, tutorials, website content), and
only when nothing matches exactly. People, orders and payments always match exactly.

## Stays in MongoDB on purpose

| What | Why |
| --- | --- |
| Sign-in, duplicate checks, every `findOne` | Must read the original record, never a copy |
| Payment, stock, seat and price checks | Same |
| UPI ids, account digits, IFSC, gift card codes, identity digits | Never copied out of MongoDB (`SEARCH_NOT_INDEXED`) |
| Audit trails, AI prompts and answers | Free text that can hold anything a person typed |
| Unit test files and cases | Always read through their run's index |
| Who a bulk delete covers | A stale match must never delete a record |
| Nearby and radius searches | Coordinates only, already on MongoDB's `2dsphere` index; they carry no text |
| Filter values and counts beside a table | MongoDB computes them inside the person's permissions |

## Not moved

| What | Note |
| --- | --- |
| About 112 in-memory tables and 13 small fixed lists | The whole list is already on the page; no request is made |
| Shop picker in pod creation (`availablePodProducts`) | Loads up to 300 products and filters them on the device; needs a search argument on the API |
| Finance release requests and pod cancellations, partner venue pods, `publicHosts` | Same: the API has no search argument |
| Google Places, Meta cities, Pexels, app store lookups | Another company's data |
| Vobiz records and OpenWA lists | Pages of another service, filtered one page at a time |
