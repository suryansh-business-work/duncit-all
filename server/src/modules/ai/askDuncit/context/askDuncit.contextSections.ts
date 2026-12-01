import type { DocumentNode } from 'graphql';
import { getUrlConfigs } from '@config/url-configs';
import { logs } from '@observability/log';
import { fenceUntrusted } from '../guard/askDuncit.guard';
import { bookings, quickToolAllowed, QUICK_TOOLS, quickToolsFor } from '../mcp/askDuncit.quickTools';
import { SNAPSHOT_COINS, SNAPSHOT_HEALTH, SNAPSHOT_UNREAD } from '../mcp/askDuncit.quickTools.queries';
import { readAsPerson } from '../mcp/askDuncit.run';
import { rankTools } from '../mcp/askDuncit.search';
import { toolSheet } from '../mcp/askDuncit.toolSheet';
import type { TurnContext } from '../turn/askDuncit.context';
import { selectedCity, snapshotProfile } from './askDuncit.account';
import { guideOverview, guideText, guideTopics } from './askDuncit.appGuide';
import { askDuncitContextBlocks } from './askDuncit.contextBlocks';

/**
 * Everything the assistant is told beyond its instructions, section by section:
 * the operators' custom context, who is asking (read live, as them), where they
 * are, the app guide and the tools this request is probably about.
 *
 * Each section is a switch in the AI portal (Ask Duncit › Prompt Context). They
 * share one size limit and are kept in this order, so when the context is full
 * the custom context survives and the conveniences go. A section that fails to
 * load is left out and logged — it must never cost the person their answer.
 */

export const CONTEXT_KEYS = ['custom_blocks', 'account_snapshot', 'selected_city', 'upcoming_bookings', 'current_page', 'app_guide', 'likely_tools'] as const;
export type ContextKey = (typeof CONTEXT_KEYS)[number];

export interface ContextSection {
  key: ContextKey;
  title: string;
  body: string;
}

type Build = (ctx: TurnContext, question: string) => Promise<string>;

const readAs = async (ctx: TurnContext, document: DocumentNode, field: string): Promise<unknown> => {
  const { data } = await readAsPerson(ctx, document);
  return data?.[field] ?? null;
};

const customBlocks: Build = async (ctx) => {
  const blocks = await askDuncitContextBlocks.forTurn({ role: ctx.role, userId: ctx.user.id, surface: ctx.surface, entityType: ctx.page.entity_type });
  if (!blocks.length) return '';
  await askDuncitContextBlocks.noteUsed(blocks.map((block) => block._id));
  return blocks.map((block) => `[${block.title}]\n${block.body}`).join('\n\n');
};

const accountSnapshot: Build = async (ctx) => {
  if (!quickToolAllowed({ name: 'my_profile', category: 'account' }, ctx.policy)) return '';
  const [profile, coins, health, unread] = await Promise.all([
    snapshotProfile(ctx),
    readAs(ctx, SNAPSHOT_COINS, 'myCoinBalance').catch(() => null),
    readAs(ctx, SNAPSHOT_HEALTH, 'myAccountHealth').catch(() => null),
    readAs(ctx, SNAPSHOT_UNREAD, 'myUnreadNotificationCount').catch(() => null),
  ]);
  if (!profile) return '';
  const healthRow = health as { total_score?: number; band?: string } | null;
  return JSON.stringify({
    username: profile.username,
    city: profile.city,
    state: profile.state,
    email_verified: profile.is_email_verified,
    phone_verified: profile.is_phone_verified,
    profile_visibility: profile.profile_visibility,
    followers: profile.followers_count,
    following: profile.following_count,
    duncit_coins: (coins as { balance?: number } | null)?.balance,
    account_health: healthRow ? `${healthRow.total_score} (${healthRow.band})` : undefined,
    unread_notifications: unread ?? undefined,
  });
};

const cityLine: Build = async (ctx) => (await selectedCity(ctx))?.name ?? '';

const upcomingBookings: Build = async (ctx) => {
  if (!quickToolAllowed({ name: 'my_bookings', category: 'pods' }, ctx.policy)) return '';
  const { upcoming, upcoming_count } = await bookings(ctx, 3);
  if (!upcoming_count) return 'No upcoming bookings.';
  return JSON.stringify({ upcoming_count, next: upcoming });
};

const currentPage: Build = async (ctx) => {
  if (ctx.page.entity_type === 'POD') return 'The person is on a pod page. “This pod” is that pod: call pod_details with no arguments to read it.';
  if (ctx.page.entity_type) return `The person is on a ${ctx.page.entity_type.toLowerCase()} page (${ctx.page.entity_id || ctx.page.route}). “This” means that page.`;
  return '';
};

const appGuide: Build = async (ctx, question) => {
  const { mwebUrl } = await getUrlConfigs();
  const topics = guideTopics(question, ctx.role);
  const overview = `You can explain: ${guideOverview(ctx.role)}.`;
  return topics.length ? `${guideText(topics, mwebUrl)}\n${overview}` : overview;
};

const likelyTools: Build = async (ctx, question) => {
  const quick = quickToolsFor(ctx.policy).map((tool) => `- ${tool.name}: ${tool.summary}`);
  const ranked = rankTools(ctx.caps.tools, question, ctx.settings.context.likely_tool_count).map(({ tool }) => toolSheet(tool, ctx.caps.requiresApproval(tool)));
  const lines: string[] = [];
  if (quick.length) lines.push('Call these directly:', ...quick);
  if (ranked.length) lines.push('Run these with call_tool — their parameters are here, so no need to look them up:', ...ranked);
  return lines.join('\n');
};

interface SectionSpec {
  title: string;
  build: Build;
  /** Written by members or partners somewhere inside: shown to the model as data. */
  untrusted?: boolean;
}

const SECTIONS: Readonly<Record<ContextKey, SectionSpec>> = {
  custom_blocks: { title: 'DUNCIT CONTEXT (from the Duncit team)', build: customBlocks },
  account_snapshot: { title: 'THIS PERSON’S ACCOUNT (live)', build: accountSnapshot, untrusted: true },
  selected_city: { title: 'SELECTED CITY (what “near me” means)', build: cityLine },
  upcoming_bookings: { title: 'THEIR UPCOMING PODS (live)', build: upcomingBookings, untrusted: true },
  current_page: { title: 'ON SCREEN', build: currentPage },
  app_guide: { title: 'HOW THE APP WORKS', build: appGuide },
  likely_tools: { title: 'TOOLS FOR THIS REQUEST', build: likelyTools },
};

async function buildSection(ctx: TurnContext, question: string, key: ContextKey): Promise<ContextSection | null> {
  const spec = SECTIONS[key];
  try {
    const raw = (await spec.build(ctx, question)).trim();
    if (!raw) return null;
    return { key, title: spec.title, body: spec.untrusted ? fenceUntrusted(`context:${key}`, raw) : raw };
  } catch (error) {
    logs.server.warn('askDuncit', 'contextSection', { error, section: key, user_id: ctx.user.id });
    return null;
  }
}

/** The sections, in order, as many as fit. A section is dropped whole rather than cut in half. */
export function fitSections(sections: readonly ContextSection[], maxChars: number): ContextSection[] {
  let left = maxChars;
  return sections.filter((section) => {
    const size = section.title.length + section.body.length + 2;
    if (size > left) return false;
    left -= size;
    return true;
  });
}

export async function contextSections(ctx: TurnContext, question: string): Promise<ContextSection[]> {
  const switches = ctx.settings.context;
  const wanted = CONTEXT_KEYS.filter((key) => switches[key]);
  const built = await Promise.all(wanted.map((key) => buildSection(ctx, question, key)));
  return fitSections(
    built.filter((section): section is ContextSection => section !== null),
    switches.max_context_chars
  );
}

export const sectionsText = (sections: readonly ContextSection[]): string => sections.map((section) => `${section.title}:\n${section.body}`).join('\n\n');

/** Every quick tool's name, for the portal's lists. */
export const QUICK_TOOL_NAMES: readonly string[] = QUICK_TOOLS.map((tool) => tool.name);
