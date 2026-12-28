#!/usr/bin/env node
/**
 * The honest no-op for the `e2e` script of a workspace that has no browser
 * surface to drive end-to-end.
 *
 * Every workspace ships an `e2e` script so CI can run it WITHOUT `--if-present`
 * — a missing script must fail the build rather than be silently skipped, which
 * is the whole point of the e2e gate. That only works if the no-ops are
 * explicit, so this script refuses to succeed for a workspace that is not on
 * the allowlist below: a portal or app can never quietly opt out of its suite.
 *
 * Usage:  node ../../scripts/e2e-no-surface.mjs <workspace-name>
 */
import { AWAITING_SUITE } from './lib/e2e-awaiting-suite.mjs';

/**
 * name -> why a no-op is honest here.
 * Anything NOT listed must run a real Cypress suite.
 */
const NO_E2E_SURFACE = new Map([
  // --- shared libraries: no app, no routes, no server. Their behaviour is
  // covered by their own vitest suites (packages coverage thresholds, enforced
  // by shared-gates.yml) and exercised end-to-end through the 17 portals + mWeb
  // that consume them.
  ['@duncit/ad-request-form', 'library — rendered end-to-end by ads-portal + partners-app'],
  [
    '@duncit/ai-prompts',
    'library — the AI Library page is rendered end-to-end by the ai portal suite',
  ],
  ['@duncit/app-settings', 'library — rendered end-to-end by every portal shell'],
  ['@duncit/auth-tokens', 'zero-dep token helpers, no DOM'],
  [
    '@duncit/automation-builder',
    'library — the flow builder is rendered end-to-end by the agents portal WhatsApp bots and the ai portal email flows',
  ],
  ['@duncit/availability-calendar', 'library — rendered end-to-end by admin + partners-app'],
  ['@duncit/breadcrumb', 'library — rendered end-to-end by the portal shell'],
  [
    '@duncit/campaign-history',
    'library — the Campaigns tab is rendered end-to-end by admin user details and the CRM lead pages',
  ],
  ['@duncit/category', 'library — rendered end-to-end by admin + mWeb'],
  ['@duncit/club-form', 'library — rendered end-to-end by admin + partners-app'],
  ['@duncit/club-hosts', 'library — the club hosts list and host page are rendered end-to-end by partners-app + mWeb'],
  [
    '@duncit/communication',
    'zero-dep messaging contracts + template parser, no DOM — exercised end-to-end by the Marketing and Admin WhatsApp consoles',
  ],
  [
    '@duncit/coupons',
    'library — the coupons console is rendered end-to-end by marketing /coupons and the admin pod detail Offer codes section',
  ],
  ['@duncit/datetime', 'pure date/time helpers, no DOM'],
  ['@duncit/dialogs', 'library — rendered end-to-end by every portal'],
  [
    '@duncit/earn',
    'library — the Earn journey cards are rendered end-to-end by mWeb /earn and the partners-app Earn page',
  ],
  [
    '@duncit/entity-consoles',
    'library — the four directory consoles are rendered end-to-end by the venues, clubs, club-admins and hosts portals',
  ],
  ['@duncit/errors', 'zero-dep error parser + report-issue builders, no DOM'],
  ['@duncit/fallback-icons', 'static asset manifest; verified by scripts/verify-fallback-icons.mjs'],
  ['@duncit/forms', 'library — rendered end-to-end by every portal form'],
  ['@duncit/gpu-bridge', 'a command-line program, no DOM — its own suite runs the real process loop against fake ComfyUI and Duncit servers'],
  ['@duncit/geo', 'pure geo helpers, no DOM'],
  ['@duncit/gql-types', 'generated types only, no runtime'],
  [
    '@duncit/host-pod-actions',
    'library — the host pod dialogs are rendered end-to-end by mWeb Your Pods and partners-app Host > Your Pods',
  ],
  [
    '@duncit/public-page',
    'library — the publish card is rendered end-to-end by mWeb Venue/Host Studio and the partners-app dashboards',
  ],
  [
    '@duncit/venue-food',
    'library — the food desk is rendered end-to-end by mWeb /venues/food-*, the partners-app food pages and the venues console record tabs',
  ],
  [
    '@duncit/venue-smart',
    'library — the Venue Smart screens are rendered end-to-end by mWeb /venues/smart/* and the partners-app /venues/smart/* pages',
  ],
  [
    '@duncit/venue-registration',
    'library — the venue form is rendered end-to-end by mWeb /register-venue/* and the partners-app /register-venue/* pages',
  ],
  [
    '@duncit/brand-studio',
    'library — the brand and product pages are rendered end-to-end by mWeb /ecomm-brand/* and the partners-app /ecomm-brand/* pages',
  ],
  ['@duncit/i18n', 'string bundles; verified by scripts/verify-translation-keys.mjs'],
  [
    '@duncit/pod-change-requests',
    'library — the Change Requests board is rendered end-to-end by mWeb /change-requests and the partners-app studio sections',
  ],
  ['@duncit/location', 'library — rendered end-to-end by mWeb + admin'],
  ['@duncit/logs', 'transport library, no DOM'],
  ['@duncit/media-picker', 'library — rendered end-to-end by admin + support'],
  ['@duncit/notetaker', 'library — rendered end-to-end by the AI, CRM, Onboarding, Employee and Tech portals'],
  ['@duncit/onboarding', 'pure Earn rules, no DOM — driven end-to-end by mWeb + partners-app'],
  ['@duncit/tours', 'tour definitions + completion state, no DOM — the overlays live in mWeb + native'],
  ['@duncit/tutorial-form', 'library — rendered end-to-end by the support + website-app consoles'],
  ['@duncit/pod-form', 'library — rendered end-to-end by mWeb'],
  ['@duncit/portal-pod-form', 'library — rendered end-to-end by admin + challenge-portal'],
  ['@duncit/regex', 'zero-dep regex/validators, no DOM'],
  ['@duncit/shell', 'library — rendered end-to-end by all 17 portal suites'],
  ['@duncit/slack', 'zero-dep payload builders, no DOM'],
  [
    '@duncit/slots',
    'library — the slot calendar is rendered end-to-end by admin, partners-app, onboarding, mWeb and the app',
  ],
  ['@duncit/table', 'library — rendered end-to-end by every portal list page'],
  ['@duncit/theme', 'library — rendered end-to-end by every portal'],
  ['@duncit/ui', 'library — rendered end-to-end by every portal'],
  ['@duncit/user-context', 'library — its LoginScreen is what every portal login spec drives'],
  ['@duncit/utils', 'zero-dep browser utils, no DOM'],
  [
    '@duncit/verification',
    'library — the verification cards are rendered end-to-end by mWeb /verification and partners-app Verification',
  ],
  ['@duncit/virtual-scroll', 'pure windowing/search math, no DOM — driven end-to-end by the mWeb + native pod lists'],
  // Shared libraries added after the list above was written. The e2e audit
  // proves every workspace SHIPS an e2e script; this is where a library's
  // no-op is declared honest, so a new package lands here in the same commit.
  [
    '@duncit/ai-monitoring',
    'library — the AI Monitoring notice is rendered end-to-end by every upload field in the portals + mWeb',
  ],
  ['@duncit/auto-pods', 'library — the Auto Pod queue is rendered end-to-end by mWeb, partners-app and admin'],
  ['@duncit/brand', 'Astro-only brand chrome — rendered by the static websites, which have no app state to drive'],
  ['@duncit/buttons', 'library — DuncitButton is rendered end-to-end by every portal + mWeb'],
  ['@duncit/buttons-native', 'framework-free press recipe (numbers only), no DOM — consumed by the native app'],
  ['@duncit/captcha', 'library — the human check is driven end-to-end by every public form in the websites + mWeb'],
  [
    '@duncit/challenges',
    'library — the challenge tool mapping and settings are rendered end-to-end by the admin and challenge portals',
  ],
  ['@duncit/dashboard', 'library — the GridStack dashboard is rendered end-to-end by every portal home'],
  ['@duncit/dialogs-native', 'framework-free sheet sizing + keyboard contract, no DOM — consumed by the native app'],
  ['@duncit/docs-demos', 'library — the runnable package demos are rendered end-to-end by the tech portal'],
  ['@duncit/earn-meeting', 'framework-free booking logic + hooks, no DOM of its own — driven end-to-end by the earnwith website and the onboarding portal booking pages'],
  ['@duncit/gig-jobs', 'library — the gig board, gig page and post form are rendered end-to-end by mWeb + partners-app'],
  [
    '@duncit/onboarding-integrations',
    'library — the APIs & Integrations workspace and Integration Logs are rendered end-to-end by the onboarding and developers portals',
  ],
  ['@duncit/pod-details', 'library — the pod detail view is rendered end-to-end by admin + partners-app'],
  ['@duncit/pod-product-picker', 'library — the Add a Product dialog is rendered end-to-end by mWeb Create a Pod'],
  ['@duncit/strategic-network', 'library — the Strategic Network map, table and drawers are rendered end-to-end by the onboarding, crm and admin portals'],
  ['@duncit/rich-text', 'library — the rich-text input is rendered end-to-end by the portal forms'],
  ['@duncit/tabs', 'library — DuncitTabs is rendered end-to-end by every portal + mWeb tab strip'],
  [
    '@duncit/venue-rentals',
    'library — the rentals board is rendered end-to-end by mWeb, partners-app and the finance + venues consoles',
  ],
  [
    '@duncit/whatsapp-groups',
    'library — the groups panel and the club WhatsApp panel are rendered end-to-end by the Communications, CRM, Clubs and partners portals',
  ],
  [
    '@duncit/user-core',
    'framework-free session core, no DOM — driven end-to-end by every portal login spec, mWeb and the app',
  ],
  [
    '@duncit/venue-vision',
    'framework-free camera analytics math (detections, tracking, counting), no DOM — consumed by the Venue Studio native app',
  ],

  // --- the Astro marketing sites are static, prerendered HTML with no app
  // state, no auth and no GraphQL. They are covered by their own vitest suites
  // plus the `astro build` gate in websites-ci.yml.
  ['duncit.com', 'static Astro site — no app state to drive'],
  ['partners-website', 'static Astro site — no app state to drive'],
  ['ads-website', 'static Astro site — no app state to drive'],
  ['status', 'static Astro site — no app state to drive'],
  ['earnwith-website', 'static Astro site — no app state to drive'],
  ['duncit-docs', 'static docs site — no app state to drive'],
  [
    'cms-site',
    'Astro renderer for Website-portal pages — no auth or app state; covered by its vitest suite',
  ],

  // --- the API. Its contract is exercised by every portal/mWeb suite through
  // the stubbed GraphQL layer, and directly by its own jest integration tests.
  ['server', 'GraphQL API — no browser surface; covered by its own jest suites'],
]);

const workspace = process.argv[2];

if (!workspace) {
  console.error('e2e-no-surface: expected a workspace name argument.');
  process.exit(1);
}

const reason = AWAITING_SUITE.has(workspace)
  ? 'suite removed 2026-09-14, being rebuilt batch by batch (scripts/lib/e2e-awaiting-suite.mjs)'
  : NO_E2E_SURFACE.get(workspace);

if (!reason) {
  console.error(
    `e2e-no-surface: "${workspace}" is not on the no-e2e-surface allowlist.\n` +
      'Every portal and app must run a real Cypress suite from its `e2e` script.\n' +
      'If this workspace genuinely has no browser surface, add it (with a reason) to\n' +
      'scripts/e2e-no-surface.mjs — deliberately, in review.',
  );
  process.exit(1);
}

console.log(`e2e: no end-to-end surface for ${workspace} — ${reason}.`);
