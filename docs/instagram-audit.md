# Instagram management — audit and gap analysis (2026-12-10)

What Duncit can already do on Instagram, what is missing, and what was fixed in
this change. Status comes from reading the code in
`server/src/modules/crm/marketing/social/` and its neighbours, not from the UI.

## How Instagram reaches MCP today

The Duncit MCP gateway derives its tools from the GraphQL schema
(`server/src/microservices/mcp/catalog/build.ts`). Every Marketing social
query and mutation is already an MCP tool with the console's own roles,
validation and `mcp_confirm` rules. A new Instagram capability therefore needs a
GraphQL operation and its `catalog/docs/*.docs.ts` entry. A separate
`mcp.duncit.com/instagram/mcp` connector would duplicate tools the Marketing
connector already serves.

## Feature status

| Area | Exists | Where | Gap |
|---|---|---|---|
| Accounts, OAuth | Facebook Login for Business and legacy Instagram Login, several accounts, sealed tokens, renewal, reconnect, daily health check with expiry reminder | `social.oauth.ts`, `social.tokens.ts`, `social.health.ts`, `providers/instagram.auth.ts` | No per-account permission diagnostics screen (scopes are stored on the account) |
| Profile | Name, username, avatar, followers, following, post count, bio and website read on each sync and shown on the account row | `providers/instagram.ts`, `AccountProfile.tsx` | Category is not read; editing the profile has no official API (manual only) |
| Feed, carousel, Reels, Stories publishing | Image, video, carousel, Reel, Story; scheduling, collaborators (≤3), first comment; failed-post recovery | `providers/instagram.publish.ts`, `social.publisher.ts`, `social.publish.*` | Alt text, Reel cover, cover moment, share-to-feed, audio name and trial Reels are built (composer, API, MCP). No user tags or location yet; campaign posts do not carry these settings yet |
| Publishing Guard | Every post that is scheduled or sent (composer, MCP, campaigns, Pod promotion, agents, the calendar's move) is checked first: posts per account in any 24 hours, minimum gap, same picture or video and almost the same caption within a window (compared only with posts of the same type), and the pod it promotes must be live, visible and not yet started. Emergency stop, dry run (`socialPublishCheck`), idempotency key on create, a campaign's launch checked whole | `social.publishGuard*.ts`, Social Accounts › Guard | Media is matched by its address, not its pixels; Meta's own `content_publishing_limit` is not read (the daily limit stays below it); the AI quality score is not a gate |
| Published media | List, detail, delete | `social.sync.ts`, `providers/post.delete.ts` | Comments on/off for a post not exposed |
| Comments | Read, reply, delete or hide, AI sentiment, automation with approvals, private reply (comment to DM) | `social.comment.*`, `social.replies.ts`, `social.privateReply.ts` | — |
| DMs | Inbox, send, start conversation, 24 h window, AI replies, lead mapping, export | `social.dm.*`, `social.chat.*`, `social.window.ts` | No icebreakers, persistent menu or quick replies |
| Webhooks | Signature checks, queued and retried deliveries, Instagram `messages`, `messaging_postbacks`, `message_reactions`, `comments`, `live_comments` | `social.webhook.*`, `providers/meta.webhooks.ts` | No `mentions` or `story_insights` fields |
| Insights | Per post (views, reach, shares, saves, watch time…) and per account per day; missing figures carry a reason, never a zero | `campaigns/social/insights/instagram.insights.ts`, `social.postInsights.ts` | Audience demographics not read |
| Followers | Known followers from DMs and comments, sending to them | `social/followers/` | Instagram has no full follower-list API, so the list is partial by design |
| Discovery | Business Discovery for creators, competitors and CRM leads | `igLeads/`, `socialIntel/`, `competitors/` | Mentions are built (webhook, Social Accounts › Mentions, MCP). Hashtag search is built (Social Accounts › Hashtags, `socialHashtagSearch`, MCP; 30 hashtags a week per account enforced). Tagged media not built |
| Reel Studio, Media Library, quality score | Exist | `modules/ai/reel/`, `mediaAsset/`, `social.quality*.ts` | — |
| Meta Ads (Marketing API) | **Not built.** `modules/ads` is Duncit's own in-app ads | — | Needs an ad account, `ads_management` permission and Meta app review |
| Commerce catalog | **Not built** | — | Needs `catalog_management` and a Commerce-approved account |
| Highlights, pinning, profile edits, interactive stickers, Notes, Broadcast Channels, Close Friends | No official API | `social.manualTasks.ts` | Built as Social Accounts › Tasks: written, done by hand in the app, marked done or skipped with who and why; no automation is possible within Meta’s terms |

## Fixed in this change: aggregate views showed 0

**Symptom.** A Reel's own insights panel showed thousands of views while
Marketing > Social Accounts > Analytics showed 0 for the period.

**Cause.** Instagram's media list has no view count, so the sync stored every
Instagram post with `views: null`. The Analytics total added `views ?? 0`, and
the per-post panel's reads went into snapshots that nothing copied back to the
post.

**Fix.**
- `social.postViews.ts`: each sync reads the insights of the 10 newest posts
  (last 30 days) that came without views, keeps the read as that day's snapshot
  and writes the views onto the post.
- Opening a post's insights also writes its views onto the post.
- A sync no longer overwrites stored views with the list's `null`.
- On first sync pass after deploy, posts still without views are filled from
  their latest snapshot. Only `null` values are filled, so it is safe to rerun.
- New `SocialAnalytics.views_counted` (how many posts have a view count).
  The Views tile shows "—" when it is 0. `views` stays `Int!`, so older portal
  builds keep working.

The posts table, a post's metrics and the Analytics total all read the same
field, so all three are fixed together. MCP's `socialAnalytics` tool gains
`views_counted` automatically.

**Cost.** Up to 10 posts per Instagram account per sync (every 3 h by default),
1–2 Graph calls each. Instagram allows about 200 calls per hour per account.

## Recommended next steps, in order

1. Done: profile read and the Instagram `mentions` webhook (each app picks the
   new field up when Webhooks › Register is pressed again).
2. Publishing extras still left: user tags and location (alt text, Reel cover,
   cover moment, share-to-feed, audio name and trial Reels are done).
3. Done: hashtag search (top and last-24-hours posts, through an account
   connected through Facebook, 30 different hashtags per account in 7 days).
   Tagged media is still left.
4. Done: manual tasks for Highlights and other app-only actions (Social
   Accounts › Tasks, `socialManualTasksTable`, create, set status, delete;
   MCP from the schema). Not built on Approvals after all: that module is the
   admin approve/deny inbox for change requests, and a task here is work a
   marketer does on the phone and marks done or skipped, with who and why.
5. Done: the Publishing Guard (Social Accounts › Guard, `socialPublishGuard`,
   `socialPublishCheck`, `saveSocialPublishGuard`, `setSocialPublishingStopped`;
   MCP from the schema, the two changes need `mcp_confirm`). Defaults: 25 posts
   per account a day, no minimum gap (Pod promotion posts a day's pods at one
   hour), copies looked for 14 days either side, captions 90 % alike.
6. Meta Ads and Commerce: product decisions first (ad account, spend approval
   flow, budget owner), then Meta app review for `ads_management` /
   `catalog_management`.
