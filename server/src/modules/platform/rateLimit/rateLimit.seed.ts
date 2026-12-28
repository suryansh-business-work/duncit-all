import { logs } from '@observability/log';
import { RateLimitRuleModel, RateLimitSystemModel, getRateLimitSettingsDoc } from './rateLimit.model';
import type { RateLimitSurface } from './rateLimit.types';

/**
 * What the console shows on a database that has never seen traffic.
 *
 * The Systems page is written by the traffic itself — every (surface, app) pair
 * that calls gets a row the first time it does — so this seed exists only so
 * the page is not blank before anybody has opened a portal, and so a system
 * carries a readable name instead of its key. A portal added after this list
 * still appears; it just names itself.
 *
 * The rules are the shipped defaults. They are created ONCE, matched on name,
 * and never overwritten: an operator who has tuned a limit keeps their number
 * across every subsequent boot.
 */

interface SeedSystem {
  surface: RateLimitSurface;
  app: string;
  label: string;
}

/** The 17 consoles, both apps, the websites and the two non-browser callers. */
const SEED_SYSTEMS: SeedSystem[] = [
  { surface: 'ADMIN_PORTAL', app: 'admin', label: 'Admin Panel' },
  { surface: 'PORTAL', app: 'ads', label: 'Ads Portal' },
  { surface: 'PORTAL', app: 'ai', label: 'AI Portal' },
  { surface: 'PORTAL', app: 'analytics', label: 'Analytics Portal' },
  { surface: 'PORTAL', app: 'challenge', label: 'Challenges Portal' },
  { surface: 'PORTAL', app: 'communications', label: 'Communications Portal' },
  { surface: 'PORTAL', app: 'crm', label: 'CRM Portal' },
  { surface: 'PORTAL', app: 'ecomm-portal', label: 'E-commerce Portal' },
  { surface: 'PORTAL', app: 'developers', label: 'Developers Portal' },
  { surface: 'PORTAL', app: 'employee', label: 'Employee Portal' },
  { surface: 'PORTAL', app: 'club-admins', label: 'Club Admins Portal' },
  { surface: 'PORTAL', app: 'clubs', label: 'Clubs Portal' },
  { surface: 'PORTAL', app: 'hosts', label: 'Hosts Portal' },
  { surface: 'PORTAL', app: 'pods', label: 'Pods Portal' },
  { surface: 'PORTAL', app: 'regional-club-admin', label: 'Regional Club Admin Portal' },
  { surface: 'PORTAL', app: 'venues', label: 'Venues Portal' },
  { surface: 'PORTAL', app: 'finance', label: 'Finance Portal' },
  { surface: 'PORTAL', app: 'hr', label: 'HR Portal' },
  { surface: 'PORTAL', app: 'legal', label: 'Legal Portal' },
  { surface: 'PORTAL', app: 'localization', label: 'Localization Portal' },
  { surface: 'PORTAL', app: 'logs', label: 'Logs Portal' },
  { surface: 'PORTAL', app: 'marketing', label: 'Marketing Portal' },
  { surface: 'PORTAL', app: 'onboarding', label: 'Onboarding Portal' },
  { surface: 'PORTAL', app: 'partners', label: 'Partners Portal' },
  { surface: 'PORTAL', app: 'products', label: 'Products Portal' },
  { surface: 'PORTAL', app: 'support', label: 'Support Portal' },
  { surface: 'PORTAL', app: 'targets', label: 'Targets Portal' },
  { surface: 'PORTAL', app: 'gig-jobs', label: 'Gig Jobs Portal' },
  { surface: 'PORTAL', app: 'mcp', label: 'MCP Portal' },
  { surface: 'PORTAL', app: 'loyalty', label: 'Loyalty Portal' },
  { surface: 'PORTAL', app: 'tests', label: 'Tests Portal' },
  { surface: 'PORTAL', app: 'intel', label: 'Duncit Intel' },
  { surface: 'PORTAL', app: 'uploads', label: 'Uploads Portal' },
  { surface: 'PORTAL', app: 'workflows', label: 'Workflows Portal' },
  { surface: 'PORTAL', app: 'agents', label: 'Agents Portal' },
  { surface: 'PORTAL', app: 'engagement', label: 'Engagement Portal' },
  { surface: 'PORTAL', app: 'learning', label: 'Learning Portal' },
  { surface: 'PORTAL', app: 'tech', label: 'Tech Portal' },
  { surface: 'PORTAL', app: 'website-app', label: 'Website Portal' },
  { surface: 'MWEB', app: 'mweb', label: 'mWeb' },
  { surface: 'NATIVE', app: 'native', label: 'Mobile App' },
  { surface: 'WEBSITE', app: 'main-website', label: 'duncit.com' },
  { surface: 'WEBSITE', app: 'ads-website', label: 'Ads Website' },
  { surface: 'WEBSITE', app: 'earnwith-website', label: 'Earn With Website' },
  { surface: 'WEBSITE', app: 'partners-website', label: 'Partners Website' },
  { surface: 'WEBSITE', app: 'status-website', label: 'Status Website' },
  { surface: 'WEBSITE', app: 'ecomm', label: 'Pet Store (ecomm.duncit.com)' },
  { surface: 'API', app: 'public-api', label: 'Public API (x-api-key)' },
  { surface: 'API', app: 'mcp-tools', label: 'MCP tools (AI clients and Ask Duncit)' },
  { surface: 'API', app: 'global-search', label: 'Header search (reads across the consoles)' },
  { surface: 'SERVER', app: 'server', label: 'Server / webhooks' },
  { surface: 'UNKNOWN', app: '-', label: 'Unidentified caller' },
];

/**
 * The shipped rules.
 *
 * Every broad ceiling ships in MONITOR, on purpose. Nobody knows what a normal
 * minute looks like for an office behind one address until the Systems and
 * Blocked pages have some days on them, and a limiter that starts refusing real
 * customers on the hour it deploys is a limiter somebody switches off entirely.
 * They record instead, and the console flips each one to ENFORCE once its
 * number has been checked against real traffic.
 *
 * The credential rule is the exception and ships ENFORCING: twenty sign-in
 * attempts from one address in five minutes is not a person having a bad day.
 *
 * The operation lists are GLOBS, so a sign-in mutation added next month is
 * already covered rather than quietly unprotected.
 */
const SEED_RULES = [
  {
    name: 'Global request ceiling',
    description:
      'A single address across every surface. The backstop that catches a script nobody has written a rule for yet. Ships in Monitor — check the Blocked page before enforcing.',
    priority: 10,
    mode: 'MONITOR',
    surface: 'ALL',
    app: '*',
    channel: 'ALL',
    key_by: 'IP',
    algorithm: 'SLIDING_WINDOW',
    limit: 600,
    window_seconds: 60,
    block_seconds: 0,
  },
  {
    name: 'Anonymous browsing ceiling',
    description:
      'Signed-out traffic only. Catches a scraper walking the public catalogue without ever touching a signed-in person.',
    priority: 20,
    mode: 'MONITOR',
    surface: 'ALL',
    app: '*',
    channel: 'GRAPHQL',
    audience: 'ANONYMOUS',
    key_by: 'IP',
    algorithm: 'SLIDING_WINDOW',
    limit: 240,
    window_seconds: 60,
    block_seconds: 0,
  },
  {
    name: 'Sign-in and one-time codes',
    description:
      'The credential-guessing rule. A breach starts a five-minute cool-off, because the attempt is worth nothing to a real person and everything to a script.',
    priority: 5,
    mode: 'ENFORCE',
    surface: 'ALL',
    app: '*',
    channel: 'GRAPHQL',
    operation_type: 'MUTATION',
    operations: [
      'login*',
      'register',
      'signup*',
      'request*Otp',
      '*WithOtp',
      'verify*Otp',
      'linkGoogleAccount',
      'linkAppleAccount',
      // Mints a row per call, so it is metered with the sign-ins it starts.
      // (loginWithTruecaller already matches login*; the web-state poll is not.)
      'startTruecallerWebLogin',
    ],
    key_by: 'IP',
    algorithm: 'SLIDING_WINDOW',
    limit: 20,
    window_seconds: 300,
    block_seconds: 300,
    message: 'Too many attempts. Please wait a few minutes before trying again.',
  },
  {
    // One search reads a dozen collections with patterns; a person searches a few
    // times a minute, a script walking the catalogue through it does not.
    name: 'Website search',
    description:
      'The public search on duncit.com/search. A visitor runs a handful of searches and opens a few categories; this caps a script walking the catalogue through it from one address.',
    priority: 6,
    mode: 'ENFORCE',
    surface: 'ALL',
    app: '*',
    channel: 'GRAPHQL',
    operations: ['websiteSearch'],
    key_by: 'IP',
    algorithm: 'SLIDING_WINDOW',
    limit: 90,
    window_seconds: 60,
    block_seconds: 0,
    message: 'Too many searches. Please wait a minute and try again.',
  },
  {
    name: 'Pet store checkout and order lookup',
    description:
      'The pet store answers anonymous callers: a Cash-on-Delivery code texts a phone, placing an order books stock, and a guest order lookup takes an order number and a contact. Enforcing from day one — a real shopper does each of these a handful of times.',
    priority: 6,
    mode: 'ENFORCE',
    surface: 'ALL',
    app: '*',
    channel: 'GRAPHQL',
    operations: ['storeRequestCodOtp', 'storeVerifyCodOtp', 'storePlaceOrder', 'storeTrackOrder'],
    key_by: 'IP',
    algorithm: 'SLIDING_WINDOW',
    limit: 20,
    window_seconds: 300,
    block_seconds: 300,
    message: 'Too many attempts. Please wait a few minutes before trying again.',
  },
  {
    name: 'Pet store breed votes and offer codes',
    description:
      'Anyone may say which breed they have and ask for the first-order code. A household taps a few breeds once; a script would tap for hours, so an address is held to a small number a minute.',
    priority: 6,
    mode: 'ENFORCE',
    surface: 'ALL',
    app: '*',
    channel: 'GRAPHQL',
    operations: ['storeVoteBreed', 'storeNameBreed', 'storeClaimOffer'],
    key_by: 'IP',
    algorithm: 'SLIDING_WINDOW',
    limit: 40,
    window_seconds: 300,
    block_seconds: 300,
    message: 'That is a lot of taps. Please try again in a few minutes.',
  },
  {
    name: 'Venue food ordering',
    description:
      'A venue QR answers anonymous callers: placing a food order opens a Razorpay order on the Razorpay account of that venue, and paying or reading one takes an order id and its key. Enforcing from day one — a real guest does each of these a handful of times.',
    priority: 6,
    mode: 'ENFORCE',
    surface: 'ALL',
    app: '*',
    channel: 'GRAPHQL',
    operations: ['placeVenueFoodOrder', 'verifyVenueFoodOrderPayment'],
    key_by: 'IP',
    algorithm: 'SLIDING_WINDOW',
    limit: 20,
    window_seconds: 300,
    block_seconds: 300,
    message: 'Too many attempts. Please wait a few minutes before trying again.',
  },
  {
    // Its own rule, not one more operation on the rule above: shipped rules are created once by
    // name and never rewritten, so a database that already holds that rule would never learn of it.
    name: 'Venue food coupon check',
    description:
      'Checking a coupon code at a venue needs no sign-in, which makes it the place a script would guess codes. The ceiling is wider than the ordering one because a whole table often shares the Wi-Fi of the venue, and a guest re-checks as their cart changes.',
    priority: 6,
    mode: 'ENFORCE',
    surface: 'ALL',
    app: '*',
    channel: 'GRAPHQL',
    operations: ['previewVenueFoodCoupon'],
    key_by: 'IP',
    algorithm: 'SLIDING_WINDOW',
    limit: 60,
    window_seconds: 300,
    block_seconds: 300,
    message: 'Too many attempts. Please wait a few minutes before trying again.',
  },
  {
    // Its own rule for the same reason as the one above.
    name: 'Venue food invoice and feedback',
    description:
      'What a guest does after a food order needs no sign-in either: the invoice is a PDF drawn on every call, a feedback photo pass lets one file be uploaded, and feedback is written once. A real guest downloads an invoice a couple of times and rates once; a whole table may share the Wi-Fi of the venue.',
    priority: 6,
    mode: 'ENFORCE',
    surface: 'ALL',
    app: '*',
    channel: 'GRAPHQL',
    operations: ['venueFoodOrderInvoicePdfBase64', 'venueFoodFeedbackUploadPass', 'submitVenueFoodFeedback'],
    key_by: 'IP',
    algorithm: 'SLIDING_WINDOW',
    limit: 30,
    window_seconds: 300,
    block_seconds: 300,
    message: 'Too many attempts. Please wait a few minutes before trying again.',
  },
  {
    // Its own rule for the same reason as the venue food ones above.
    name: 'Venue staff screen sign-in',
    description:
      'A venue staff screen (the kitchen TV link) signs in with an e-mail and a password the owner set — no Duncit account and no captcha — which makes it the place a script would guess passwords. A kitchen signs its screens in a few times a day, and the whole staff often shares the Wi-Fi of the venue.',
    priority: 6,
    mode: 'ENFORCE',
    surface: 'ALL',
    app: '*',
    channel: 'GRAPHQL',
    operations: ['signInVenueKitchen'],
    key_by: 'IP',
    algorithm: 'SLIDING_WINDOW',
    limit: 10,
    window_seconds: 300,
    block_seconds: 900,
    message: 'Too many sign-in attempts. Please wait a few minutes before trying again.',
  },
  {
    // Its own rule for the same reason as the venue food ones above.
    name: 'Venue device pairing',
    description:
      'A new phone joins a venue with a six-digit code and no Duncit account, which makes it the place a script would walk the codes. The server also counts wrong codes per caller; this caps the calls themselves. Pairing a phone takes a couple of calls.',
    priority: 6,
    mode: 'ENFORCE',
    surface: 'ALL',
    app: '*',
    channel: 'GRAPHQL',
    operations: ['previewVenuePairing', 'acceptVenuePairing', 'declineVenuePairing'],
    key_by: 'IP',
    algorithm: 'SLIDING_WINDOW',
    limit: 20,
    window_seconds: 300,
    block_seconds: 900,
    message: 'Too many attempts. Please wait a few minutes before trying again.',
  },
  {
    // Its own rule for the same reason as the venue food ones above.
    name: 'Venue table QR',
    description:
      'A guest scanning a table sticker reads which table it is and can call a staff member, with no sign-in. One staff call per table stays open however often it is pressed; this caps a script. A whole café may share the Wi-Fi of the venue.',
    priority: 6,
    mode: 'ENFORCE',
    surface: 'ALL',
    app: '*',
    channel: 'GRAPHQL',
    operations: ['venueTableByQr', 'callVenueStaff'],
    key_by: 'IP',
    algorithm: 'SLIDING_WINDOW',
    limit: 60,
    window_seconds: 300,
    block_seconds: 300,
    message: 'Too many attempts. Please wait a few minutes before trying again.',
  },
  {
    // Its own rule for the same reason as the venue food ones above.
    name: 'Event requests',
    description:
      'Asking a host or venue for an event messages its owner in the app. One open request per member per host or venue is already enforced by the database; this caps how many different hosts and venues one account can ask in an hour. Enforcing from day one — a real member asks a handful.',
    priority: 6,
    mode: 'ENFORCE',
    surface: 'ALL',
    app: '*',
    channel: 'GRAPHQL',
    operation_type: 'MUTATION',
    audience: 'AUTHENTICATED',
    operations: ['requestEvent'],
    key_by: 'USER',
    algorithm: 'SLIDING_WINDOW',
    limit: 20,
    window_seconds: 3600,
    block_seconds: 0,
    message: 'You have sent a lot of requests. Please try again later.',
  },
  {
    // The Venue Kit form's codes already sit under "Sign-in and one-time codes"
    // (request*Otp / verify*Otp); the submit that spends them is metered here.
    name: 'Venue Kit interest form',
    description:
      'Registering interest in the Venue Kit (duncit.com/venue-kit and the Venues console). Each submit needs a fresh email code, so a real venue sends one or two; this caps a script replaying the form from one address.',
    priority: 6,
    mode: 'ENFORCE',
    surface: 'ALL',
    app: '*',
    channel: 'GRAPHQL',
    operation_type: 'MUTATION',
    operations: ['submitVenueKitInterest'],
    key_by: 'IP',
    algorithm: 'SLIDING_WINDOW',
    limit: 20,
    window_seconds: 300,
    block_seconds: 300,
    message: 'Too many attempts. Please wait a few minutes before trying again.',
  },
  {
    // A public form behind the captcha; each request is posted on Slack and mailed to
    // the address typed, so a script replaying it from one address is capped here.
    name: 'Venue plan request form',
    description:
      'Asking to buy a venue plan (Contact for purchase on duncit.com/solutions/plans). A real venue sends one or two requests; this caps a script replaying the form from one address.',
    priority: 6,
    mode: 'ENFORCE',
    surface: 'ALL',
    app: '*',
    channel: 'GRAPHQL',
    operation_type: 'MUTATION',
    operations: ['submitVenuePlanRequest'],
    key_by: 'IP',
    algorithm: 'SLIDING_WINDOW',
    limit: 10,
    window_seconds: 300,
    block_seconds: 300,
    message: 'Too many attempts. Please wait a few minutes before trying again.',
  },
  {
    // Its codes sit under "Sign-in and one-time codes" like the Venue Kit's; the
    // booking that spends them is metered here.
    name: 'Earn with Duncit meeting booking',
    description:
      'Booking an onboarding meeting on an Earn with Duncit role page (club admin, host, venue, brand, freelancer). Each booking needs a fresh email code, so a real visitor books once; this caps a script replaying the form from one address.',
    priority: 6,
    mode: 'ENFORCE',
    surface: 'ALL',
    app: '*',
    channel: 'GRAPHQL',
    operation_type: 'MUTATION',
    operations: ['bookEarnMeeting'],
    key_by: 'IP',
    algorithm: 'SLIDING_WINDOW',
    limit: 10,
    window_seconds: 300,
    block_seconds: 300,
    message: 'Too many attempts. Please wait a few minutes before trying again.',
  },
  {
    // A campaign's form carries a captcha and only a live campaign takes it; this
    // caps a script replaying it from one address.
    name: 'Website campaign forms',
    description: 'Sending the lead form of a Website Campaign (duncit.com, Earn With, Ads and Partner websites). A person sends one; this caps a script sending it over and over from one address.',
    priority: 6,
    mode: 'ENFORCE',
    surface: 'ALL',
    app: '*',
    channel: 'GRAPHQL',
    operation_type: 'MUTATION',
    operations: ['submitWebsiteCampaignLead'],
    key_by: 'IP',
    algorithm: 'SLIDING_WINDOW',
    limit: 10,
    window_seconds: 300,
    block_seconds: 300,
    message: 'Too many attempts. Please wait a few minutes before trying again.',
  },
  {
    // A page sends a batch every few seconds at most, so a real visitor stays far
    // below this; it stops one address from making up impressions.
    name: 'Website campaign and occasion figures',
    description: 'The counters a website reports for Website Campaigns and Occasions, per address. A visitor who reads many pages sends a few dozen batches in this time.',
    priority: 6,
    mode: 'ENFORCE',
    surface: 'ALL',
    app: '*',
    channel: 'GRAPHQL',
    operation_type: 'MUTATION',
    operations: ['recordWebsiteExperienceEvents'],
    key_by: 'IP',
    algorithm: 'SLIDING_WINDOW',
    limit: 240,
    window_seconds: 300,
    block_seconds: 0,
    message: 'Too many requests.',
  },
  {
    // Each launch starts a real browser. The module has its own ceiling on open
    // ones; this stops a client that opens and closes them in a loop.
    name: 'Simulator launches per person',
    description: 'How often one person, or an AI acting for them, may open an App Web Simulator browser.',
    priority: 6,
    mode: 'ENFORCE',
    surface: '*',
    app: '*',
    channel: 'GRAPHQL',
    operation_type: 'MUTATION',
    operations: ['createSimulatorSession', 'testSimulatorAccount'],
    audience: 'AUTHENTICATED',
    key_by: 'USER',
    algorithm: 'SLIDING_WINDOW',
    limit: 20,
    window_seconds: 600,
    block_seconds: 0,
    message: 'Too many simulators opened. Please wait a few minutes.',
  },
  {
    // AI clients over MCP and Ask Duncit run tools as the person, and a model
    // stuck in a retry loop writes far faster than anyone clicking Save. Every
    // tool call carries the `mcp-tools` label (set by the server, not a
    // header), so this holds them to a pace of their own. Enforcing from day
    // one, like the credential rule: thirty changes a minute is already more
    // than a person reviewing each one can follow.
    name: 'MCP tool writes per person',
    description:
      'Changes made through MCP tools — Claude, ChatGPT and the other AI clients, and Ask Duncit — per signed-in person. The consoles people use by hand are not counted here.',
    priority: 7,
    mode: 'ENFORCE',
    surface: 'API',
    app: 'mcp-tools',
    channel: 'GRAPHQL',
    operation_type: 'MUTATION',
    audience: 'AUTHENTICATED',
    key_by: 'USER',
    algorithm: 'SLIDING_WINDOW',
    limit: 30,
    window_seconds: 60,
    block_seconds: 0,
    message: 'Too many changes through MCP tools in the last minute.',
  },
  {
    name: 'MCP tool reads per person',
    description:
      'Reads made through MCP tools, per signed-in person. Ships in Monitor — check the Blocked page against real AI-client traffic before enforcing.',
    priority: 7,
    mode: 'MONITOR',
    surface: 'API',
    app: 'mcp-tools',
    channel: 'GRAPHQL',
    operation_type: 'QUERY',
    audience: 'AUTHENTICATED',
    key_by: 'USER',
    algorithm: 'SLIDING_WINDOW',
    limit: 240,
    window_seconds: 60,
    block_seconds: 0,
    message: 'Too many reads through MCP tools in the last minute.',
  },
  {
    // One search reads every kind of record the person's roles open, so the question that matters is how
    // often someone searches, not how many reads that makes. The reads carry the `global-search` label
    // and show on Systems on their own.
    name: 'Header search per person',
    description: 'How fast one signed-in person may run the header search (plain and AI). Each search reads many lists as them.',
    priority: 7,
    mode: 'ENFORCE',
    surface: '*',
    app: '*',
    channel: 'GRAPHQL',
    operation_type: 'QUERY',
    operations: ['globalSearch'],
    audience: 'AUTHENTICATED',
    key_by: 'USER',
    algorithm: 'SLIDING_WINDOW',
    limit: 60,
    window_seconds: 60,
    block_seconds: 0,
    message: 'Too many searches. Please wait a moment.',
  },
  {
    // Every AI search is a model call that costs money, so it has a pace of its own.
    name: 'Header AI search per person',
    description: 'How fast one signed-in person may ask the AI mode of the header search.',
    priority: 7,
    mode: 'ENFORCE',
    surface: '*',
    app: '*',
    channel: 'GRAPHQL',
    operation_type: 'QUERY',
    operations: ['globalSearchAi'],
    audience: 'AUTHENTICATED',
    key_by: 'USER',
    algorithm: 'SLIDING_WINDOW',
    limit: 12,
    window_seconds: 60,
    block_seconds: 0,
    message: 'Too many AI searches. Please wait a minute.',
  },
  {
    name: 'Mutation ceiling per account',
    description: 'How fast one signed-in account may write. Reads are untouched.',
    priority: 30,
    mode: 'MONITOR',
    surface: 'ALL',
    app: '*',
    channel: 'GRAPHQL',
    operation_type: 'MUTATION',
    audience: 'AUTHENTICATED',
    key_by: 'USER',
    algorithm: 'SLIDING_WINDOW',
    limit: 120,
    window_seconds: 60,
    block_seconds: 0,
  },
  {
    name: 'Uploads',
    description:
      'Files cost real storage and CPU, so they get their own, much lower ceiling — with a burst, because picking six photos at once is one action.',
    priority: 40,
    mode: 'MONITOR',
    surface: 'ALL',
    app: '*',
    channel: 'REST',
    paths: ['/upload*'],
    key_by: 'IP_USER',
    algorithm: 'TOKEN_BUCKET',
    limit: 60,
    window_seconds: 60,
    burst: 20,
    block_seconds: 0,
  },
  {
    name: 'Public API keys',
    description:
      'The venue partner API. Per KEY rather than per address, because one integration behind one address is still one integration. This one replaced a limit that was hardcoded in the middleware.',
    priority: 50,
    mode: 'ENFORCE',
    surface: 'API',
    app: '*',
    channel: 'REST',
    key_by: 'API_KEY',
    algorithm: 'SLIDING_WINDOW',
    limit: 120,
    window_seconds: 60,
    block_seconds: 0,
  },
  {
    name: 'Socket connections',
    description:
      'Chat and presence handshakes — how often one address may OPEN a socket, not how much it says once open. A reconnect storm is what this catches. Handshakes are deliberately left out of the Systems counts: a socket is a session, and mixing it into a per-request table would make one column mean two things.',
    priority: 60,
    mode: 'MONITOR',
    surface: 'ALL',
    app: '*',
    channel: 'SOCKET',
    key_by: 'IP',
    algorithm: 'SLIDING_WINDOW',
    limit: 60,
    window_seconds: 60,
    block_seconds: 0,
  },
];

/** Create the singleton, the shipped rules and the system catalogue. */
export async function seedRateLimitDefaults(): Promise<void> {
  await getRateLimitSettingsDoc();

  await RateLimitSystemModel.bulkWrite(
    SEED_SYSTEMS.map((s) => ({
      updateOne: {
        filter: { surface: s.surface, app: s.app },
        // Only the label is refreshed: the counters belong to traffic, and a
        // boot must never reset them.
        update: { $set: { label: s.label }, $setOnInsert: { requests: 0, blocked: 0 } },
        upsert: true,
      },
    })),
    { ordered: false },
  );

  const existing = await RateLimitRuleModel.find({}, 'name').lean();
  const known = new Set(existing.map((r) => r.name));
  const missing = SEED_RULES.filter((r) => !known.has(r.name));
  if (missing.length === 0) return;
  await RateLimitRuleModel.insertMany(missing, { ordered: false });
  logs.server.info('rateLimit', 'seed', { created: missing.length });
}
