/**
 * Console ↔ MCP parity: every GraphQL operation a console's own source sends
 * is reachable on that console's MCP connector, or is kept out of MCP on
 * purpose with a reason (catalog.skipped). The catalog is the REAL one, built
 * from the API's typeDefs exactly as the server builds it, and the operations
 * are read from the console's source files — so a screen that starts calling a
 * new query, or a query filed under another console's category, fails here by
 * name instead of being missing for the agents (CLAUDE.md rule 84).
 */
import fs from 'node:fs';
import path from 'node:path';
import { Kind, parse, type DocumentNode } from 'graphql';
import { resolvers, typeDefsByModule } from '@modules/index';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { alsoOnFor, APP_PERSON_ONLY, CONNECTOR_SHARED_FIELDS } from '../../catalog/connector-shared';
import { findEndpoint } from '../../catalog/endpoints';
import { CONSOLE_SHARED_FIELDS, categoriesOf } from '../../catalog/self-service';
import { isListedOn, refusalFor } from '../../catalog/visibility';
import type { GraphQLTool } from '../../tools/tool.types';
import { READ_WRITE, settings } from './fixtures';

registerCatalogSource({ typeDefsByModule, resolvers });
const catalog = getCatalog();

const REPO_ROOT = path.resolve(__dirname, '../../../../../..');

const ENTITY_CONSOLES = 'packages/entity-consoles/src';
// A club's WhatsApp panel (@duncit/whatsapp-groups): the Clubs console's tab and the partners' club admin page.
const CLUB_WHATSAPP = 'packages/whatsapp-groups/src/club';
/** The AiSensy wallet, tier and billed rates (@duncit/whatsapp-groups): the Communications console's AiSensy dashboard. */
const AISENSY_WALLET = 'packages/whatsapp-groups/src/aisensy-wallet';
// A club admin's hosts list and host page (@duncit/club-hosts): the partners' club admin pages, also on mWeb.
const CLUB_HOSTS = 'packages/club-hosts/src';
/** The model picker the AI, Intel and Tech consoles share, with its own query. */
const MODEL_PICKERS = 'packages/shell/src/ai-models';
/** Studio Options (@duncit/shell): the Venues, Hosts, Club Admins and Products consoles mount it. */
const STUDIO_FLAGS = 'packages/shell/src/studio-flags';
/** The Earn journeys, host apply flow and survey gate mWeb mounts (@duncit/earn). */
const EARN = 'packages/earn/src';
/** The five studio apps (Venue, Host, Club Admin, Brand, Gig Jobs): the member app's screens plus their own few documents. */
const STUDIO_APP = 'app/studio-app/src';
/** The flow builder, flows list and run views the Agents (WhatsApp bots) and AI (email flows) consoles mount (@duncit/automation-builder). */
const AUTOMATION_BUILDER = 'packages/automation-builder/src';

/**
 * What the CRM app's own frame sends. A portal's frame sends the same from
 * @duncit/shell and the packages it mounts (the profile page, Ask Duncit, the
 * background tasks, a table's change log and bulk delete, the dashboard layout,
 * the upload fields, the rich text editor), so they are no console's screens
 * and lend its connector nothing.
 */
const APP_CHROME: ReadonlySet<string> = new Set([
  // Who is signed in, the languages and their words, the platform's settings, and Report an issue.
  'QUERY:me',
  'QUERY:publicLocales',
  'QUERY:publicTranslations',
  'QUERY:publicAppSettings',
  'QUERY:publicFeatureFlags',
  // The sign-in screen's demo workspace.
  'QUERY:publicClientConfig',
  'MUTATION:submitAppFeedback',
  // The profile page.
  'QUERY:myPortalAccess',
  'QUERY:myMailPreferences',
  'QUERY:myWhatsappPreference',
  'QUERY:myCommunicationPreference',
  'MUTATION:setMyMailPreference',
  'MUTATION:setMyWhatsappPreference',
  'MUTATION:setMyLocale',
  'MUTATION:updateMyProfile',
  'MUTATION:updateMyProfileVisibility',
  // The header search: every record the person may open, and its AI mode.
  'QUERY:globalSearch',
  'QUERY:globalSearchAi',
  // Ask Duncit.
  'QUERY:agentAvailability',
  'QUERY:askBots',
  'MUTATION:agentChat',
  'MUTATION:askBotChat',
  // The background tasks, and what every table offers.
  'QUERY:myBackgroundJobs',
  'QUERY:bulkDeletableTables',
  'QUERY:tableChangeLogs',
  'MUTATION:startBulkDelete',
  'MUTATION:cancelBackgroundJob',
  'MUTATION:dismissBackgroundJob',
  'MUTATION:clearFinishedBackgroundJobs',
  // The dashboard's layout, the upload fields and the rich text editor.
  'QUERY:myDashboardLayout',
  'MUTATION:saveDashboardLayout',
  'MUTATION:resetDashboardLayout',
  'QUERY:uploadSettings',
  'QUERY:aiMonitoringConfig',
  'MUTATION:aiImproveRichText',
]);

/**
 * Each console checked: its connector, where its screens live, and a floor on
 * how many operations they send, so a source that moved cannot pass unread.
 * Left out: Developers, whose API keys are kept out of MCP, and Duncit Lite,
 * which has its own schema (lite.connector.unit.test.ts).
 */
/** The verification trail table both Onboarding and admin mount (@duncit/verification/logs). */
const VERIFICATION_LOGS = 'packages/verification/src/logs-mui';
/** The Slack alerts card Support, Finance and Venues mount (@duncit/slack/mui). */
const SLACK_ALERTS = 'packages/slack/src/mui/queries.ts';
/** The Learning editor Support's Learnings and the Website console's Apps › Learning videos both render. */
const TUTORIAL_FORM = 'packages/tutorial-form/src';

/** The Strategic Network tab and results the Onboarding, CRM and Admin consoles mount (@duncit/strategic-network). */
const STRATEGIC = 'packages/strategic-network/src';
/** Its research results alone: a user's page in Admin shows those and never a nearby list. */
const STRATEGIC_RESULTS = `${STRATEGIC}/queries.ts`;
/** Its nearby lists: the Nearby tab of every lead on the CRM portal. */
const STRATEGIC_NEARBY = `${STRATEGIC}/nearby`;

// The Learning player (@duncit/shell): captions, play and watched, sent by the Partners app and the Learning console.
const LEARNING_PLAYER = 'packages/shell/src/learning-player';
// The comment thread under a Learning video (@duncit/shell): comments, replies, likes, shares, edit, delete and moderator remove.
const LEARNING_COMMENTS = 'packages/shell/src/learning-comments';
// The "Ask AI about what you learned" chat (@duncit/shell): ask, read the saved chat and clear it.
const LEARNING_ASK = 'packages/shell/src/learning-ask';

// The brand pages and the venue application (@duncit/brand-studio, @duncit/venue-registration): the Partners app and mWeb mount both.
const PARTNER_PAGES = ['packages/brand-studio/src', 'packages/venue-registration/src'];

const CONSOLES: ReadonlyArray<{ connector: string; sources: readonly string[]; atLeast: number; chrome?: ReadonlySet<string> }> = [
  // A user's Chats tab is the CRM console's own section, mounted from its source.
  // A user's Verification tab mounts the trail table from @duncit/verification/logs.
  { connector: 'admin', sources: ['portals/admin/src', 'portals/crm/src/components/social-chats', VERIFICATION_LOGS, STRATEGIC_RESULTS], atLeast: 50 },
  { connector: 'ads', sources: ['portals/ads-portal/src'], atLeast: 3 },
  { connector: 'ai', sources: ['portals/ai/src', MODEL_PICKERS, AUTOMATION_BUILDER], atLeast: 25 },
  { connector: 'analytics', sources: ['portals/analytics/src'], atLeast: 15 },
  { connector: 'challenge', sources: ['portals/challenge-portal/src'], atLeast: 12 },
  { connector: 'club-admins', sources: ['portals/club-admins/src', `${ENTITY_CONSOLES}/club-admins`, STUDIO_FLAGS], atLeast: 5 },
  { connector: 'agents', sources: ['portals/agents/src', AUTOMATION_BUILDER], atLeast: 30 },
  { connector: 'clubs', sources: ['portals/clubs/src', `${ENTITY_CONSOLES}/clubs`, CLUB_WHATSAPP], atLeast: 6 },
  // Its AiSensy dashboard mounts the wallet panel Marketing shares (@duncit/whatsapp-groups).
  { connector: 'communications', sources: ['portals/communications/src', 'packages/whatsapp-groups/src/queries.ts', AISENSY_WALLET], atLeast: 30 },
  // The Duncit CRM app is the same console on a phone, so its operations count too.
  { connector: 'crm', sources: ['portals/crm/src', 'app/crm-app/src', STRATEGIC_NEARBY], atLeast: 150, chrome: APP_CHROME },
  { connector: 'ecomm-portal', sources: ['portals/ecomm-portal/src'], atLeast: 45 },
  { connector: 'engagement', sources: ['portals/engagement/src'], atLeast: 13 },
  { connector: 'employee', sources: ['portals/employee/src'], atLeast: 12 },
  // Settings › Slack alerts mounts the card from @duncit/slack/mui.
  { connector: 'finance', sources: ['portals/finance/src', SLACK_ALERTS], atLeast: 50 },
  { connector: 'gig-jobs', sources: ['portals/gig-jobs/src'], atLeast: 5 },
  { connector: 'hosts', sources: ['portals/hosts/src', `${ENTITY_CONSOLES}/hosts`, STUDIO_FLAGS], atLeast: 5 },
  { connector: 'hr', sources: ['portals/hr/src'], atLeast: 30 },
  { connector: 'intel', sources: ['portals/intel/src', MODEL_PICKERS], atLeast: 25 },
  // Staff-only Learnings: the portals list, the videos, their subtitles, a play and a watch.
  { connector: 'learning', sources: ['portals/learning/src', LEARNING_PLAYER, LEARNING_COMMENTS, LEARNING_ASK], atLeast: 5 },
  { connector: 'legal', sources: ['portals/legal/src'], atLeast: 25 },
  { connector: 'localization', sources: ['portals/localization/src'], atLeast: 5 },
  { connector: 'logs', sources: ['portals/logs/src'], atLeast: 1 },
  { connector: 'loyalty', sources: ['portals/loyalty/src'], atLeast: 30 },
  // Its WhatsApp campaigns mount the Communications console's own pickers and forms.
  { connector: 'marketing', sources: ['portals/marketing/src', 'portals/communications/src/pages/whatsapp-page/aisensy.queries.ts'], atLeast: 100 },
  { connector: 'mcp', sources: ['portals/mcp/src'], atLeast: 6 },
  // Verification › Logs is the trail table from @duncit/verification/logs.
  { connector: 'onboarding', sources: ['portals/onboarding/src', VERIFICATION_LOGS, STRATEGIC], atLeast: 40 },
  { connector: 'partners', sources: ['portals/partners-app/src', CLUB_WHATSAPP, CLUB_HOSTS, LEARNING_PLAYER, ...PARTNER_PAGES], atLeast: 65 },
  { connector: 'pods', sources: ['portals/pods/src', `${ENTITY_CONSOLES}/pods`], atLeast: 25 },
  { connector: 'products', sources: ['portals/products/src', STUDIO_FLAGS], atLeast: 35 },
  { connector: 'regional-club-admin', sources: ['portals/regional-club-admin/src'], atLeast: 5 },
  { connector: 'support', sources: ['portals/support/src', SLACK_ALERTS, TUTORIAL_FORM], atLeast: 30 },
  { connector: 'targets', sources: ['portals/targets/src'], atLeast: 7 },
  { connector: 'tech', sources: ['portals/tech/src', MODEL_PICKERS], atLeast: 70 },
  { connector: 'tests', sources: ['portals/tests/src'], atLeast: 45 },
  { connector: 'uploads', sources: ['portals/uploads/src'], atLeast: 8 },
  // Plan requests › Slack alerts mounts the card from @duncit/slack/mui.
  { connector: 'venues', sources: ['portals/venues/src', `${ENTITY_CONSOLES}/venues`, STUDIO_FLAGS, SLACK_ALERTS], atLeast: 10 },
  { connector: 'workflows', sources: ['portals/workflows/src'], atLeast: 35 },
  { connector: 'website-app', sources: ['portals/website-app/src', TUTORIAL_FORM], atLeast: 30 },
];

type RootKind = 'QUERY' | 'MUTATION';

function sourceFiles(source: string): string[] {
  if (fs.statSync(source).isFile()) return [source];
  return fs.readdirSync(source, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(source, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' || entry.name === 'generated' ? [] : sourceFiles(full);
    return /\.tsx?$/.test(entry.name) && !/\.(test|cy)\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

const INTERPOLATION = /\$\{[^}]*\}/g;

/**
 * One document with its interpolations dropped: only the root fields matter
 * here. A fragment appended after the operation simply goes; fields spliced
 * inside a selection (`field { ${FIELDS} }`) would leave it empty, so that
 * shape is read again with a stand-in field.
 */
function parseDocument(body: string): DocumentNode {
  try {
    return parse(body.replaceAll(INTERPOLATION, ''));
  } catch {
    return parse(body.replaceAll(INTERPOLATION, '__typename'));
  }
}

/**
 * Every gql document in a file, tagged (a portal) or passed to `gql()` (the CRM
 * app). A `gql` written as inline code in a comment (a backtick or a letter
 * right before it) is not a template, so it is skipped.
 */
function documentsIn(file: string): DocumentNode[] {
  const text = fs.readFileSync(file, 'utf8');
  return [...text.matchAll(/(?<![\w`])gql\(?`([\s\S]*?)`/g)].map((match) => parseDocument(match[1]));
}

/** The root fields of a document's queries and mutations, as `KIND:field`. */
function rootFieldsOf(doc: DocumentNode): string[] {
  return doc.definitions.flatMap((definition) => {
    if (definition.kind !== Kind.OPERATION_DEFINITION || definition.operation === 'subscription') return [];
    const kind: RootKind = definition.operation === 'mutation' ? 'MUTATION' : 'QUERY';
    return definition.selectionSet.selections.flatMap((selection) =>
      selection.kind === Kind.FIELD && !selection.name.value.startsWith('__') ? [`${kind}:${selection.name.value}`] : []
    );
  });
}

const graphqlTools = new Map<string, GraphQLTool>(
  catalog.tools.flatMap((tool) => (tool.source === 'graphql' ? [[`${tool.kind}:${tool.field}`, tool] as const] : []))
);
const skipped = new Set<string>(catalog.skipped.map((entry) => `${entry.kind}:${entry.field}`));

describe.each(CONSOLES)('the $connector console', ({ connector, sources, atLeast, chrome }) => {
  const operations = [
    ...new Set(sources.flatMap((source) => sourceFiles(path.join(REPO_ROOT, source)).flatMap((file) => documentsIn(file).flatMap(rootFieldsOf)))),
  ].sort();
  const lent = [...(CONNECTOR_SHARED_FIELDS.get(connector) ?? [])];

  it('was read: its screens send GraphQL operations', () => {
    expect(operations.length).toBeGreaterThanOrEqual(atLeast);
  });

  it('can do on its MCP connector everything its screens do', () => {
    const unreachable = operations.filter((operation) => {
      const tool = graphqlTools.get(operation);
      if (!tool) return !skipped.has(operation);
      return !isListedOn(tool, connector) && !chrome?.has(operation);
    });
    expect(unreachable).toEqual([]);
  });

  it('counts as its frame only what it really sends and its connector does not list', () => {
    const wrong = [...(chrome ?? [])].filter((operation) => {
      const tool = graphqlTools.get(operation);
      return !operations.includes(operation) || (tool && isListedOn(tool, connector));
    });
    expect(wrong).toEqual([]);
  });

  it('is lent only operations its screens really send, so the list cannot rot', () => {
    // Uploads and Loyalty are lent whole pages whose screens live in shared packages; those have their own tests.
    const shared = connector === 'marketing' ? (CONSOLE_SHARED_FIELDS.find(([category]) => category === connector)?.[1] ?? []) : [];
    expect([...shared, ...lent].filter((operation) => !operations.includes(operation))).toEqual([]);
  });

  it('is lent only tools its own categories do not already list', () => {
    const own = findEndpoint(connector)?.categories ?? [];
    const redundant = lent.filter((operation) => {
      const tool = graphqlTools.get(operation);
      return !tool || categoriesOf(tool).some((category) => own.includes(category));
    });
    expect(redundant).toEqual([]);
  });
});

describe('the member apps', () => {
  // mWeb's host apply and survey gate are @duncit/earn's screens (shared with the Partners portal). The studio
  // apps mount the member app's screens and add a few documents of their own (the login slider).
  const operations = [
    ...new Set(
      ['app/mweb/src', 'app/mobile-app/src', STUDIO_APP, EARN, ...PARTNER_PAGES].flatMap((source) => sourceFiles(path.join(REPO_ROOT, source)).flatMap((file) => documentsIn(file).flatMap(rootFieldsOf)))
    ),
  ];
  const lent = [...(CONNECTOR_SHARED_FIELDS.get('app') ?? [])];

  it('were read: both send GraphQL operations', () => {
    expect(operations.length).toBeGreaterThanOrEqual(400);
  });

  it('do nothing a member cannot do on the member or partner connector, less what only the person may do', () => {
    const unreachable = operations.filter((operation) => {
      const tool = graphqlTools.get(operation);
      if (!tool) return !skipped.has(operation);
      return !APP_PERSON_ONLY.has(operation) && !isListedOn(tool, 'app') && !isListedOn(tool, 'partners');
    });
    expect(unreachable).toEqual([]);
  });

  it('are lent only what they send and their categories do not already list', () => {
    const own = findEndpoint('app')?.categories ?? [];
    const wrong = lent.filter((operation) => {
      const tool = graphqlTools.get(operation);
      return !operations.includes(operation) || !tool || categoriesOf(tool).some((category) => own.includes(category));
    });
    expect(wrong).toEqual([]);
  });

  it('keep what only the person may do with the person, each with a reason and each still sent by an app', () => {
    for (const [operation, reason] of APP_PERSON_ONLY) {
      expect({ operation, sent: operations.includes(operation), lent: lent.includes(operation) }).toEqual({ operation, sent: true, lent: false });
      expect(reason.length).toBeGreaterThan(10);
    }
  });

  it('give a plain member the host’s preview and their message preferences, and never a payment or a card’s code', () => {
    const member = { user: { id: '64b7f0c2a1e4c9d3f0a1b2c9', email: 'm@duncit.test', roles: ['USER', 'MCP_USER'] }, scopes: READ_WRITE, settings: settings() };
    const refusals = (keys: string[]) => keys.map((key) => [key, graphqlTools.has(key) ? refusalFor(graphqlTools.get(key) as GraphQLTool, member) : 'no tool']);
    expect(refusals(['QUERY:potentialPodEarnings', 'QUERY:myCommissionOffers', 'MUTATION:setMyWhatsappPreference', 'QUERY:podChallenge']).map(([, refusal]) => refusal)).toEqual([
      null,
      null,
      null,
      null,
    ]);
    expect(refusals(['MUTATION:createRazorpayOrder', 'MUTATION:redeemGiftCard', 'MUTATION:setCommissionOfferStatus']).map(([, refusal]) => refusal)).toEqual([
      'no tool',
      'NO_PORTAL_ACCESS',
      'NO_PORTAL_ACCESS',
    ]);
  });
});

describe('an operation lent to a connector', () => {
  it('covers every connector it names, each of them a real one that is checked above', () => {
    const checked = new Set([...CONSOLES.map(({ connector }) => connector), 'app']);
    expect([...CONNECTOR_SHARED_FIELDS.keys()].filter((connector) => !findEndpoint(connector) || !checked.has(connector))).toEqual([]);
  });

  it('is listed on that connector and keeps its own name, category and connectors', () => {
    const models = graphqlTools.get('MUTATION:setOpenAiDefaultModel');
    expect(models && { name: models.name, category: models.category, alsoOn: models.alsoOn, confirm: models.confirm }).toEqual({
      name: 'ai_set_open_ai_default_model',
      category: 'ai',
      alsoOn: ['tech'],
      confirm: true,
    });
    expect(models && ['tech', 'ai', 'finance'].map((connector) => isListedOn(models, connector))).toEqual([true, true, false]);
  });

  it('is lent to the member app only when the app sends it, so a console tool is not offered to every member', () => {
    const takeDown = graphqlTools.get('MUTATION:takeDownReportedContent');
    expect(takeDown && ['legal', 'app'].map((connector) => isListedOn(takeDown, connector))).toEqual([true, false]);
  });

  it('matches the kind as well as the name, and adds nothing for an operation no console borrows', () => {
    expect(alsoOnFor('podsTable', 'QUERY')).toEqual(['clubs', 'hosts', 'loyalty', 'onboarding']);
    expect(alsoOnFor('podsTable', 'MUTATION')).toBeUndefined();
    expect(alsoOnFor('commissionOfferStats', 'QUERY')).toBeUndefined();
  });

  it('opens for a person whose only console borrows it, and for nobody else', () => {
    const tool = graphqlTools.get('MUTATION:approveVenue');
    const viewer = (roles: string[]) => ({
      user: { id: '64b7f0c2a1e4c9d3f0a1b2c9', email: 'someone@duncit.test', roles },
      scopes: READ_WRITE,
      settings: settings(),
    });
    const intel = graphqlTools.get('QUERY:intelSettings');
    expect(intel && refusalFor(intel, viewer(['INTEL_USER']))).toBeNull();
    expect(intel && refusalFor(intel, viewer(['LOYALTY_MANAGER']))).toBe('NO_PORTAL_ACCESS');
    expect(tool && isListedOn(tool, 'onboarding')).toBe(true);
    // The rest of the AI console stays closed to an Intel user.
    const models = graphqlTools.get('QUERY:openAiModelCatalog');
    expect(models && refusalFor(models, viewer(['INTEL_USER']))).toBe('NO_PORTAL_ACCESS');
  });

  it('gives Communications the AiSensy wallet, tier and billed rates as reads, still Marketing’s tools, and never the rate changes', () => {
    const viewer = (roles: string[]) => ({
      user: { id: '64b7f0c2a1e4c9d3f0a1b2c9', email: 'someone@duncit.test', roles },
      scopes: READ_WRITE,
      settings: settings(),
    });
    const reads = ['QUERY:whatsappWallet', 'QUERY:whatsappObservedRates', 'QUERY:whatsappRates'].map((key) => graphqlTools.get(key));
    expect(
      reads.map((tool) => tool && { name: tool.name, category: tool.category, alsoOn: tool.alsoOn, on: ['marketing', 'communications', 'finance'].map((connector) => isListedOn(tool, connector)) })
    ).toEqual([
      { name: 'marketing_whatsapp_wallet', category: 'marketing', alsoOn: ['communications'], on: [true, true, false] },
      { name: 'marketing_whatsapp_observed_rates', category: 'marketing', alsoOn: ['communications'], on: [true, true, false] },
      { name: 'marketing_whatsapp_rates', category: 'marketing', alsoOn: ['communications'], on: [true, true, false] },
    ]);
    expect(reads.map((tool) => tool && refusalFor(tool, viewer(['COMMUNICATIONS_MANAGER'])))).toEqual([null, null, null]);
    expect(reads.map((tool) => tool && refusalFor(tool, viewer(['LOYALTY_MANAGER'])))).toEqual(['NO_PORTAL_ACCESS', 'NO_PORTAL_ACCESS', 'NO_PORTAL_ACCESS']);
    // Changing what messages cost stays on Marketing's connector.
    const writes = ['MUTATION:updateWhatsappRates', 'MUTATION:applyObservedWhatsappRates'].map((key) => graphqlTools.get(key));
    expect(writes.map((tool) => tool && isListedOn(tool, 'communications'))).toEqual([false, false]);
  });
});

/** The operations one screen's own folders send. */
const operationsIn = (...sources: string[]) => [
  ...new Set(sources.flatMap((source) => sourceFiles(path.join(REPO_ROOT, source)).flatMap((file) => documentsIn(file).flatMap(rootFieldsOf)))),
];
const sharedWith = (connector: string) => CONSOLE_SHARED_FIELDS.find(([category]) => category === connector)?.[1] ?? new Set<string>();

describe('a screen that moved to another console', () => {
  it('Coupons: everything the screen does is on the Loyalty connector, and Loyalty is lent nothing else', () => {
    // The package also holds the pod page's documents, which only that page sends.
    const podPage = new Set(['QUERY:coupons', 'QUERY:couponsForPod', 'QUERY:couponsForPodTable']);
    // A coupon's timed offer is sent from Offer Notifications, which picks its cities with `locations`.
    const operations = operationsIn(
      'packages/coupons/src',
      'portals/loyalty/src/pages/coupons',
      'portals/loyalty/src/pages/offer-notifications'
    ).filter((operation) => !podPage.has(operation));
    expect(operations).toEqual(expect.arrayContaining(['QUERY:couponsTable', 'MUTATION:createCoupon', 'MUTATION:deleteCoupon']));
    const unreachable = operations.filter((operation) => {
      const tool = graphqlTools.get(operation);
      return !tool || !isListedOn(tool, 'loyalty');
    });
    expect(unreachable).toEqual([]);
    expect([...sharedWith('loyalty')].filter((operation) => !operations.includes(operation))).toEqual([]);
  });

  it('Coupons: still Finance’s tools, still reached from the Finance connector', () => {
    const tool = graphqlTools.get('MUTATION:createCoupon');
    expect(tool && { category: tool.category, alsoIn: tool.alsoIn }).toEqual({ category: 'finance', alsoIn: ['loyalty'] });
  });

  it('Mail Preferences: both halves are on the Communications connector and no longer lent to Marketing', () => {
    const operations = operationsIn('portals/communications/src/pages/mail-preferences-page').sort();
    expect(operations).toEqual([
      'QUERY:mailPreferenceAnalytics',
      'QUERY:mailPreferenceLogDetail',
      'QUERY:mailPreferenceLogsTable',
      'QUERY:whatsappPreferenceLogDetail',
      'QUERY:whatsappPreferenceLogsTable',
    ]);
    const listing = operations.map((operation) => {
      const tool = graphqlTools.get(operation);
      return [operation, Boolean(tool && isListedOn(tool, 'communications')), Boolean(tool && isListedOn(tool, 'marketing'))];
    });
    expect(listing).toEqual(operations.map((operation) => [operation, true, false]));
  });
});

describe('a console-shared operation', () => {
  it('keeps its own name and category, and is listed on both connectors', () => {
    const popups = graphqlTools.get('QUERY:appPopupsTable');
    expect(popups && { category: popups.category, alsoIn: popups.alsoIn }).toEqual({ category: 'platform', alsoIn: ['marketing'] });
    expect(popups && isListedOn(popups, 'marketing')).toBe(true);
    expect(popups && isListedOn(popups, 'admin')).toBe(true);
  });

  it('is not listed on a connector whose console never sends it', () => {
    const popups = graphqlTools.get('QUERY:appPopupsTable');
    expect(popups && isListedOn(popups, 'finance')).toBe(false);
  });
});

/**
 * The front ends read nowhere above, each with why it lends no connector anything. The checks
 * below hold every reason to the code, so a screen that starts sending an operation of its own
 * fails here and gets a console entry (and a connector) instead of being missed by the agents.
 */
const UNREAD_FRONTENDS: Readonly<Record<string, string>> = {
  'portals/developers': 'manages a person’s own API keys; apiKeyTypeDefs is kept out of MCP whole',
};

const operationsOf = (source: string): string[] => [
  ...new Set(sourceFiles(path.join(REPO_ROOT, source)).flatMap((file) => documentsIn(file).flatMap(rootFieldsOf))),
];

describe('every front end in the repository', () => {
  const read = new Set([...CONSOLES.flatMap((entry) => entry.sources), 'app/mweb/src', 'app/mobile-app/src', STUDIO_APP]);
  const frontends = ['portals', 'app'].flatMap((root) =>
    fs
      .readdirSync(path.join(REPO_ROOT, root), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(REPO_ROOT, root, entry.name, 'package.json')))
      .map((entry) => `${root}/${entry.name}`)
  );

  it('found the portals and apps', () => {
    expect(frontends.length).toBeGreaterThanOrEqual(CONSOLES.length);
  });

  it.each(frontends)('%s is read for its operations, or says why it lends no connector anything', (frontend) => {
    expect(read.has(`${frontend}/src`) || frontend in UNREAD_FRONTENDS).toBe(true);
  });

  it('exempts only front ends that exist and are not read', () => {
    for (const frontend of Object.keys(UNREAD_FRONTENDS)) {
      expect(frontends).toContain(frontend);
      expect(read.has(`${frontend}/src`)).toBe(false);
    }
  });

  it('the Developers portal sends only operations kept out of MCP on purpose', () => {
    const operations = operationsOf('portals/developers/src');
    expect(operations.length).toBeGreaterThan(0);
    expect(operations.filter((operation) => !skipped.has(operation))).toEqual([]);
  });

});
