import { PORTAL_ROLE_REQUIREMENTS } from '@modules/portals/portal.constants';
import type { SurfaceHost } from './askBot.links';

/**
 * Every Duncit surface the navigation bot can send someone to.
 *
 * `key` matches the frontend's own `appConfig.key` (and so the keys in
 * PORTAL_ROLE_REQUIREMENTS / PORTAL_REGISTRY); `host` and `dev_port` are the
 * addresses from `deploy/nginx/duncit.com` and each app's vite/astro config, so
 * a link resolves in whichever environment asked for it.
 *
 * The roles are NOT restated here — they are read from the login gate's own map,
 * which is the thing that actually decides, so the bot can never tell someone
 * they have access to a console the gate then turns them away from.
 */
export type SurfaceKind = 'PORTAL' | 'APP' | 'WEBSITE';

export interface Surface extends SurfaceHost {
  key: string;
  name: string;
  kind: SurfaceKind;
  /** One sentence: what this surface is for, and who works in it. */
  summary: string;
}

export const SURFACES: readonly Surface[] = [
  // ---- Staff consoles -----------------------------------------------------
  {
    key: 'admin',
    name: 'Admin',
    kind: 'PORTAL',
    host: 'admin.duncit.com',
    dev_port: 2002,
    summary:
      'The platform control room: users, roles, clubs, pods, venues, hosts, categories, cities, settings and the approval inboxes.',
  },
  {
    key: 'tech',
    name: 'Tech',
    kind: 'PORTAL',
    host: 'tech.duncit.com',
    dev_port: 2009,
    summary:
      'Platform plumbing: environment variables, feature flags, maintenance mode, email templates and logs, telemetry, server/Docker operations and app builds.',
  },
  {
    key: 'finance',
    name: 'Finance',
    kind: 'PORTAL',
    host: 'finance.duncit.com',
    dev_port: 2008,
    summary:
      'Money: payments, refunds, settlements, wallets, coupons, expenses, invoices and payout approvals. Duncit Coin and gift cards live in the Loyalty console.',
  },
  {
    key: 'support',
    name: 'Support',
    kind: 'PORTAL',
    host: 'support.duncit.com',
    dev_port: 2010,
    summary: 'Tickets, live support chat, grievances, FAQs and account-health follow-ups.',
  },
  {
    key: 'crm',
    name: 'CRM',
    kind: 'PORTAL',
    host: 'crm.duncit.com',
    dev_port: 2007,
    summary:
      'Leads and outreach: calls, WhatsApp campaigns, email templates, reminders, surveys and the sales pipeline.',
  },
  {
    key: 'ads',
    name: 'Ads',
    kind: 'PORTAL',
    host: 'ads-portal.duncit.com',
    dev_port: 2006,
    summary: 'Advertiser accounts, ad campaigns, creatives, placements and ad performance.',
  },
  {
    key: 'marketing',
    name: 'Marketing',
    kind: 'PORTAL',
    host: 'marketing.duncit.com',
    dev_port: 2015,
    summary: 'Campaigns, newsletters, short links, attribution and marketing content.',
  },
  {
    key: 'website-app',
    name: 'Website Console',
    kind: 'PORTAL',
    host: 'website.duncit.com',
    dev_port: 2011,
    summary: 'The content behind duncit.com: pages, navigation, blog, newsroom, careers and policies.',
  },
  {
    key: 'legal',
    name: 'Legal',
    kind: 'PORTAL',
    host: 'legal.duncit.com',
    dev_port: 2012,
    summary: 'Legal documents, contracts, policies and grievance records.',
  },
  {
    key: 'ai',
    name: 'AI',
    kind: 'PORTAL',
    host: 'ai.duncit.com',
    dev_port: 2013,
    summary: 'The AI prompt library and the AI features the platform runs on.',
  },
  {
    key: 'products',
    name: 'Products',
    kind: 'PORTAL',
    host: 'products.duncit.com',
    dev_port: 2014,
    summary: 'The shop catalogue: brands, products, variants, inventory, orders and product moderation.',
  },
  {
    key: 'onboarding',
    name: 'Onboarding',
    kind: 'PORTAL',
    host: 'onboarding.duncit.com',
    dev_port: 2016,
    summary: 'Partner onboarding: host, venue, brand and club applications, meetings and verification.',
  },
  {
    key: 'hr',
    name: 'HR',
    kind: 'PORTAL',
    host: 'hr.duncit.com',
    dev_port: 2017,
    summary: 'People operations: jobs, applicants, employees, attendance and leave.',
  },
  {
    key: 'employee',
    name: 'Employee',
    kind: 'PORTAL',
    host: 'employee.duncit.com',
    dev_port: 2018,
    summary: "An employee's own console: profile, attendance, leave and payslips.",
  },
  {
    key: 'partners',
    name: 'Partners App',
    kind: 'PORTAL',
    host: 'partners-app.duncit.com',
    dev_port: 2005,
    summary:
      'Where hosts, venues, e-commerce brands and club admins run their own business with Duncit.',
  },
  {
    key: 'regional-club-admin',
    name: 'Regional Club Admin',
    kind: 'PORTAL',
    host: 'regional-club-admin.duncit.com',
    dev_port: 2029,
    summary:
      "A Regional Club Admin's own console: the region canvas, the Club Admins under them, and the clubs and pods below those people.",
  },
  {
    key: 'venues',
    name: 'Venues',
    kind: 'PORTAL',
    host: 'venues.duncit.com',
    dev_port: 2030,
    summary:
      'Every venue on Duncit, from an application awaiting review to a live space taking bookings — one list, and a full detail page behind each row.',
  },
  {
    key: 'clubs',
    name: 'Clubs',
    kind: 'PORTAL',
    host: 'clubs.duncit.com',
    dev_port: 2031,
    summary:
      'Every club on Duncit: its admins, its pods, its media and its content, with a full detail page behind each row.',
  },
  {
    key: 'club-admins',
    name: 'Club Admins',
    kind: 'PORTAL',
    host: 'club-admins.duncit.com',
    dev_port: 2032,
    summary:
      'Every club admin on Duncit, their commission, the clubs they run, and a full detail page behind each row.',
  },
  {
    key: 'pods',
    name: 'Pods',
    kind: 'PORTAL',
    host: 'pods.duncit.com',
    dev_port: 2034,
    summary:
      'Every pod on Duncit, counted by where it is in its life — upcoming, running now, or already settled.',
  },
  {
    key: 'communications',
    name: 'Communications',
    kind: 'PORTAL',
    host: 'communications.duncit.com',
    dev_port: 2035,
    summary:
      'The console for the messages Duncit sends its members. It holds the dashboard and your profile today; its screens are still being built.',
  },
  {
    key: 'logs',
    name: 'Logs',
    kind: 'PORTAL',
    host: 'logs.duncit.com',
    dev_port: 2036,
    summary:
      'The console for what the server, the apps and every console log. It holds the dashboard and your profile today; its screens are still being built.',
  },
  {
    key: 'analytics',
    name: 'Analytics',
    kind: 'PORTAL',
    host: 'analytics.duncit.com',
    dev_port: 2037,
    summary:
      'The console for charts on users, pods, clubs, club admins and hosts — one rearrangeable dashboard each, with headline numbers against the previous period, trends, breakdowns and short top-ten rankings.',
  },
  {
    key: 'ecomm-portal',
    name: 'E-commerce',
    kind: 'PORTAL',
    host: 'ecomm-portal.duncit.com',
    dev_port: 2038,
    summary:
      'The console that runs the Duncit Pet Store: which catalogue products are on the shelf and how they read there, pet types, categories, filters, collections, the store home page, orders, returns, customers, reviews, store coupons, abandoned carts, back-in-stock alerts and the store settings.',
  },
  {
    key: 'localization',
    name: 'Localization',
    kind: 'PORTAL',
    host: 'localization.duncit.com',
    dev_port: 2042,
    summary:
      'The console for the languages Duncit ships in (Locales) and every user-facing string (Translations) — add a language, see how complete and up to date each one is, edit entries page by page, and have AI translate a language from English as a background job.',
  },
  {
    key: 'targets',
    name: 'Targets',
    kind: 'PORTAL',
    host: 'targets.duncit.com',
    dev_port: 2044,
    summary:
      'The console for the goals each team is working towards. It holds the dashboard and your profile today; its screens are still being built.',
  },
  {
    key: 'gig-jobs',
    name: 'Gig Jobs',
    kind: 'PORTAL',
    host: 'gig-jobs.duncit.com',
    dev_port: 2045,
    summary:
      'The console for Gig Jobs: every gig hosts, venue owners and brand owners post (close, reopen or delete it), the freelancers who are interested and their shared contact, every freelancer who joined from Earn with Duncit, and the gig categories.',
  },
  {
    key: 'mcp',
    name: 'MCP',
    kind: 'PORTAL',
    host: 'mcp.duncit.com',
    dev_port: 2046,
    summary:
      "The console for connecting AI apps (Claude, ChatGPT, Gemini) to Duncit over MCP: each console's connector URL, the AI apps you have connected and ending a connection, every tool call made for you, and — for MCP managers — everyone's usage and the MCP safety settings. The AI only ever acts with the consoles you already have.",
  },
  {
    key: 'loyalty',
    name: 'Loyalty',
    kind: 'PORTAL',
    host: 'loyalty.duncit.com',
    dev_port: 2047,
    summary:
      'The console for Duncit Coin and gift cards: the coin dashboard, every coin transaction and the coin settings; virtual gift cards sold in the app with their history; and printed (physical) gift cards — generate a batch of scratch cards, track each card and batch, and read the full history.',
  },
  {
    key: 'tests',
    name: 'Tests',
    kind: 'PORTAL',
    host: 'tests.duncit.com',
    dev_port: 2048,
    summary:
      'The console for testing and quality: the confidence score and coverage dashboard, unit test runs (every test row by row, coverage, what each file mocks, the Cypress specs), E2E runs and flows, stress runs, regression reports between runs, the manual test board (drag-and-drop cases with rich-text steps, comments and history), SonarQube, and the platform monitoring that moved from Tech — telemetry, error boundaries and the GraphQL monitor.',
  },
  {
    key: 'intel',
    name: 'Duncit Intel',
    kind: 'PORTAL',
    host: 'intel.duncit.com',
    dev_port: 2049,
    summary:
      'Internal business intelligence: a private AI chat over company knowledge — uploaded PDFs, images and text, GitHub code and issues, Slack, Gmail, live MongoDB data and MCP tools — with sources cited, staging/production/both scopes, per-person chat history, a Media Manager, sync and index dashboards, connector settings and approvals for every production change.',
  },
  {
    key: 'uploads',
    name: 'Uploads',
    kind: 'PORTAL',
    host: 'uploads.duncit.com',
    dev_port: 2050,
    summary:
      'The console for every file uploaded anywhere on Duncit — images, videos, documents, reel exports and app builds: a dashboard of storage by store, kind, surface and uploader with disk usage and AI scan results; a searchable file table and folder browser with each file\'s full history (who uploaded or deleted it, when and from where); uploads, including a signed upload link for scripts and import from a URL; the upload settings; and the Media Organizer. Files over ImageKit\'s 20 MB limit are kept on Duncit\'s own server.',
  },
  {
    key: 'agents',
    name: 'Agents',
    kind: 'PORTAL',
    host: 'agents.duncit.com',
    dev_port: 2052,
    summary:
      'The console for Duncit bots and automations. It is new: sign in, a welcome dashboard and your profile, with no bot screens yet.',
  },
  {
    key: 'engagement',
    name: 'Engagement',
    kind: 'PORTAL',
    host: 'engagement.duncit.com',
    dev_port: 2053,
    summary:
      'The console for Duncit engagement. It is new: sign in, a welcome dashboard and your profile, with no engagement screens yet.',
  },
  {
    key: 'learning',
    name: 'Learning',
    kind: 'PORTAL',
    host: 'learning.duncit.com',
    dev_port: 2054,
    summary:
      'The console for Duncit learning. It is new: sign in, a welcome dashboard and your profile, with no learning screens yet.',
  },
  {
    key: 'workflows',
    name: 'Workflows',
    kind: 'PORTAL',
    host: 'workflows.duncit.com',
    dev_port: 2051,
    summary:
      'The console where Duncit does repeated work by itself: workflows drawn on a canvas from steps that reach every Duncit console\'s tools, Duncit Intel, AI decisions and AI agents; run by hand, on a schedule or from an AI client; with live runs, replay, approvals by people, changes taken back, ratings, insights, logs of every AI decision with lessons, and settings that keep risky changes with a person.',
  },
  {
    key: 'ecomm',
    name: 'Duncit Pet Store',
    kind: 'WEBSITE',
    host: 'ecomm.duncit.com',
    dev_port: 2039,
    summary:
      'The online pet store: shop by pet, category or collection, product pages with delivery checks and reviews, a cart, checkout by UPI/card/net banking or Cash on Delivery (as a Duncit member or a guest), order tracking, cancellations and returns.',
  },
  {
    key: 'hosts',
    name: 'Hosts',
    kind: 'PORTAL',
    host: 'hosts.duncit.com',
    dev_port: 2033,
    summary:
      'Every host on Duncit, from an application awaiting review to a host running pods — their categories, commission and pods, with a full detail page behind each row.',
  },
  {
    key: 'challenge',
    name: 'Challenges',
    kind: 'PORTAL',
    host: 'challenge.duncit.com',
    dev_port: 2026,
    summary: 'Challenges, their entries and the leaderboards they feed.',
  },
  {
    key: 'developers',
    name: 'Developers',
    kind: 'PORTAL',
    host: 'developers.duncit.com',
    dev_port: 2027,
    summary: 'API keys, webhooks and the public API documentation.',
  },

  // ---- Member apps --------------------------------------------------------
  {
    key: 'mweb',
    name: 'mWeb (member web app)',
    kind: 'APP',
    host: 'mweb.duncit.com',
    dev_port: 2003,
    summary:
      'What members use in a browser: discover and join pods, clubs, the shop, wallet, coins, profile and support.',
  },
  {
    key: 'app',
    name: 'Duncit mobile app',
    kind: 'APP',
    // The app's deep links ARE mWeb URLs — the OS hands a verified
    // mweb.duncit.com link to the app when it is installed (see dev.md), so a
    // link the bot gives opens the screen either way.
    host: 'mweb.duncit.com',
    dev_port: 0,
    summary:
      'The Android/iOS app. Screen-for-screen identical to mWeb, and an mweb.duncit.com link opens the matching screen in the app when it is installed.',
  },

  // ---- Public websites ----------------------------------------------------
  {
    key: 'website',
    name: 'duncit.com (main website)',
    kind: 'WEBSITE',
    host: 'duncit.com',
    dev_port: 2000,
    summary: 'The public marketing site: what Duncit is, safety, policies, careers, help and contact.',
  },
  {
    key: 'partners-website',
    name: 'Partners website',
    kind: 'WEBSITE',
    host: 'partners.duncit.com',
    dev_port: 2004,
    summary: 'The public pitch to hosts, venues and brands, and the way in to the Partners App.',
  },
  {
    key: 'earnwith-website',
    name: 'Earn with Duncit',
    kind: 'WEBSITE',
    host: 'earnwith.duncit.com',
    dev_port: 2025,
    summary: 'The public landing page for earning with Duncit.',
  },
  {
    key: 'ads-website',
    name: 'Advertise with Duncit',
    kind: 'WEBSITE',
    host: 'ads.duncit.com',
    dev_port: 2020,
    summary: 'The public landing page for advertisers, separate from the Ads console.',
  },
];

export const SURFACE_BY_KEY: ReadonlyMap<string, Surface> = new Map(
  SURFACES.map((surface) => [surface.key, surface])
);

/** The roles that open a console, from the login gate's own map. */
export const surfaceRoles = (key: string): readonly string[] => PORTAL_ROLE_REQUIREMENTS[key] ?? [];
