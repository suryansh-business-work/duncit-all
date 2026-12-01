import type { DocumentNode } from 'graphql';
import { getUrlConfigs } from '@config/url-configs';
import { appFormat } from '@utils/app-time';
import type { ChatToolDef } from '@services/openai/openai.stream';
import { recordAudit } from '../audit/askDuncitAudit.service';
import type { MessageToolCall } from '../conversation/askDuncitMessage.model';
import { fenceUntrusted } from '../guard/askDuncit.guard';
import type { AskDuncitRolePolicy } from '../settings/askDuncitSettings.types';
import type { TurnContext } from '../turn/askDuncit.context';
import { currencySymbol, selectedCity } from '../context/askDuncit.account';
import { CLUBS, MY_BOOKINGS, MY_PROFILE, POD_BY_ID, POD_BY_SLUGS, PODS } from './askDuncit.quickTools.queries';
import type { EngineIds, EngineResult } from './askDuncit.engine';
import { readAsPerson } from './askDuncit.run';
import { searchTerms } from './askDuncit.search';

/**
 * The questions people ask most, each answered in ONE call with a short, ready
 * answer: pods near me, one pod, my bookings, clubs, my own profile.
 *
 * The API's own tools can answer these too, but only as full rows — a city's
 * pods no longer fit in one tool result — and only after finding and reading
 * the right tool. Every one of these is a read, runs through Apollo as the
 * person (so their own visibility rules decide what comes back), and can be
 * switched off per role or per person like any other tool.
 */

type Row = Record<string, unknown>;

export interface QuickTool {
  name: string;
  title: string;
  /** The MCP area whose switch also covers it. */
  category: string;
  summary: string;
  definition: ChatToolDef;
  run(ctx: TurnContext, args: Row): Promise<unknown>;
}

const fn = (name: string, description: string, properties: Row, required: string[] = []): ChatToolDef => ({
  type: 'function',
  function: { name, description, parameters: { type: 'object', properties, required, additionalProperties: false } },
});

const text = (value: unknown, max = 200): string => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const limitOf = (value: unknown, fallback: number, max: number): number => Math.min(Math.max(Math.round(Number(value)) || fallback, 1), max);

async function read<T>(ctx: TurnContext, document: DocumentNode, variables: Row, field: string): Promise<T> {
  const { data, errors } = await readAsPerson(ctx, document, variables);
  const value = data?.[field];
  if (value === null || value === undefined) throw new Error(errors?.[0]?.message ?? 'Nothing came back');
  return value as T;
}

/* ------------------------------------ pods ------------------------------------ */

interface PodRow {
  id: string;
  pod_id: string;
  pod_title: string;
  pod_date_time: string;
  pod_end_date_time: string | null;
  pod_type: string;
  pod_amount: number;
  seats_taken: number;
  no_of_spots: number;
  host_names: string[] | null;
  club_slug: string;
  place_label: string | null;
  locality: string | null;
  pod_mode: string;
  pod_hashtag: string[] | null;
}

const WHEN = ['ANY', 'TODAY', 'TOMORROW', 'WEEKEND', 'THIS_WEEK'] as const;
type When = (typeof WHEN)[number];
const DAY_MS = 86_400_000;

const dayKey = (date: Date): string => appFormat(date, 'yyyy-MM-dd');

/** Whether an instant falls in the asked window, by the app's own calendar days. */
export function inWindow(iso: string, when: When, now = new Date()): boolean {
  const date = new Date(iso);
  if (when === 'ANY') return true;
  if (when === 'TODAY') return dayKey(date) === dayKey(now);
  if (when === 'TOMORROW') return dayKey(date) === dayKey(new Date(now.getTime() + DAY_MS));
  const within = date.getTime() - now.getTime() < 7 * DAY_MS;
  if (when === 'THIS_WEEK') return within;
  return within && ['6', '7'].includes(appFormat(date, 'i'));
}

const isFree = (pod: Pick<PodRow, 'pod_type' | 'pod_amount'>): boolean => pod.pod_type === 'FREE' || pod.pod_amount <= 0;
const seatsLeft = (pod: Pick<PodRow, 'seats_taken' | 'no_of_spots'>): string =>
  pod.no_of_spots > 0 ? String(Math.max(pod.no_of_spots - pod.seats_taken, 0)) : 'open';

async function podCard(ctx: TurnContext, pod: PodRow) {
  const [{ mwebUrl }, symbol] = await Promise.all([getUrlConfigs(), currencySymbol(ctx)]);
  return {
    id: pod.id,
    title: pod.pod_title,
    starts: appFormat(new Date(pod.pod_date_time), "EEE d MMM yyyy, h:mm a"),
    place: pod.place_label || pod.locality || (pod.pod_mode === 'VIRTUAL' ? 'Online' : ''),
    price: isFree(pod) ? 'Free' : `${symbol}${pod.pod_amount}`,
    spots_left: seatsLeft(pod),
    hosts: (pod.host_names ?? []).slice(0, 3),
    url: `${mwebUrl}/club/${pod.club_slug}/pod/${pod.pod_id}`,
  };
}

/** How many of the asked words a pod answers to. */
function podScore(pod: PodRow, terms: readonly string[]): number {
  const haystack = [pod.pod_title, pod.place_label, pod.locality, ...(pod.host_names ?? []), ...(pod.pod_hashtag ?? [])].join(' ').toLowerCase();
  return terms.filter((term) => haystack.includes(term)).length;
}

async function findPods(ctx: TurnContext, args: Row) {
  const city = await selectedCity(ctx);
  const everywhere = args.everywhere === true || !city;
  const when: When = WHEN.includes(args.when as When) ? (args.when as When) : 'ANY';
  const limit = limitOf(args.limit, 5, 8);
  const rows = await read<PodRow[]>(ctx, PODS, { filter: { is_active: true, ...(everywhere ? {} : { location_id: city?.id }) } }, 'pods');
  const now = Date.now();
  const upcoming = rows
    .filter((pod) => new Date(pod.pod_date_time).getTime() > now && inWindow(pod.pod_date_time, when))
    .filter((pod) => args.free_only !== true || isFree(pod))
    .filter((pod) => typeof args.max_price !== 'number' || isFree(pod) || pod.pod_amount <= args.max_price)
    .sort((a, b) => new Date(a.pod_date_time).getTime() - new Date(b.pod_date_time).getTime());
  const terms = searchTerms(text(args.query)).filter((term) => !['pod', 'near', 'nearby'].includes(term));
  const matching = terms.length
    ? upcoming
        .map((pod) => ({ pod, score: podScore(pod, terms) }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((entry) => entry.pod)
    : upcoming;
  const shown = matching.length ? matching : upcoming;
  return {
    city: everywhere ? 'all cities' : city?.name,
    matched: matching.length,
    note: terms.length && !matching.length && upcoming.length ? 'Nothing matched those words; these are other upcoming pods.' : undefined,
    pods: await Promise.all(shown.slice(0, limit).map((pod) => podCard(ctx, pod))),
  };
}

interface PodDetail extends PodRow {
  pod_description: string;
  pod_info: string | null;
  what_this_pod_offers: string[];
  available_perks: string[];
  payment_terms: string | null;
  place_detail: string | null;
  is_active: boolean;
}

async function podDetails(ctx: TurnContext, args: Row) {
  const asked = text(args.pod) || (ctx.page.entity_type === 'POD' ? ctx.page.entity_id : '');
  if (!asked) return { error: 'Say which pod: pass the id from find_pods or my_bookings.' };
  const path = /\/club\/([^/?#]+)\/pod\/([^/?#]+)/.exec(asked);
  const slugs = path ? [path[1], path[2]] : asked.split('/');
  const pod =
    slugs.length === 2
      ? await read<PodDetail>(ctx, POD_BY_SLUGS, { club: slugs[0], pod: slugs[1] }, 'podBySlugs')
      : await read<PodDetail>(ctx, POD_BY_ID, { id: asked }, 'pod');
  return {
    ...(await podCard(ctx, pod)),
    live: pod.is_active,
    ends: pod.pod_end_date_time ? appFormat(new Date(pod.pod_end_date_time), "EEE d MMM yyyy, h:mm a") : undefined,
    about: text(pod.pod_description, 1200),
    place_detail: text(pod.place_detail, 300),
    offers: pod.what_this_pod_offers.slice(0, 12),
    perks: pod.available_perks.slice(0, 12),
    payment_terms: text(pod.payment_terms, 600),
    more: text(pod.pod_info, 600),
  };
}

interface BookingRow {
  id: string;
  seats: number;
  status: string;
  pod: PodRow | null;
}

export async function bookings(ctx: TurnContext, limit: number) {
  const rows = await read<BookingRow[]>(ctx, MY_BOOKINGS, {}, 'myPodMemberships');
  const now = Date.now();
  const withPod = rows.filter((row): row is BookingRow & { pod: PodRow } => Boolean(row.pod));
  const startOf = (row: { pod: PodRow }) => new Date(row.pod.pod_date_time).getTime();
  const card = async (row: BookingRow & { pod: PodRow }) => ({ booking_id: row.id, seats: row.seats, ...(await podCard(ctx, row.pod)) });
  const upcoming = withPod.filter((row) => startOf(row) > now).sort((a, b) => startOf(a) - startOf(b));
  const past = withPod.filter((row) => startOf(row) <= now).sort((a, b) => startOf(b) - startOf(a));
  return {
    upcoming_count: upcoming.length,
    past_count: past.length,
    upcoming: await Promise.all(upcoming.slice(0, limit).map(card)),
    past: await Promise.all(past.slice(0, limit).map(card)),
  };
}

/* ------------------------------------ clubs ----------------------------------- */

interface ClubRow {
  id: string;
  club_id: string;
  club_name: string;
  locality: string;
  club_description: string | null;
  followers_count: number;
  is_verified: boolean;
}

async function findClubs(ctx: TurnContext, args: Row) {
  const city = await selectedCity(ctx);
  const everywhere = args.everywhere === true || !city;
  const { mwebUrl } = await getUrlConfigs();
  const rows = await read<ClubRow[]>(
    ctx,
    CLUBS,
    { filter: { is_active: true, search: text(args.query) || undefined, ...(everywhere ? {} : { location_id: city?.id }) } },
    'clubs'
  );
  return {
    city: everywhere ? 'all cities' : city?.name,
    matched: rows.length,
    clubs: rows.slice(0, limitOf(args.limit, 5, 8)).map((club) => ({
      id: club.id,
      name: club.club_name,
      area: club.locality,
      about: text(club.club_description, 160),
      followers: club.followers_count,
      verified: club.is_verified,
      url: `${mwebUrl}/club/${club.club_id}`,
    })),
  };
}

/* ----------------------------------- the list ---------------------------------- */

export const QUICK_TOOLS: readonly QuickTool[] = [
  {
    name: 'find_pods',
    title: 'Find pods',
    category: 'pods',
    summary: 'Upcoming pods in the person’s city, by words, day and price.',
    definition: fn('find_pods', 'Upcoming pods, soonest first. Uses the person’s selected city unless everywhere is true. Use it for “pods near me”, “badminton this weekend”, “free events”.', {
      query: { type: 'string', maxLength: 120, description: 'What kind of pod, in English (e.g. "badminton", "open mic"). Leave out for any.' },
      when: { type: 'string', enum: [...WHEN] },
      free_only: { type: 'boolean' },
      max_price: { type: 'number', minimum: 0 },
      everywhere: { type: 'boolean', description: 'Search every city, not only the selected one.' },
      limit: { type: 'integer', minimum: 1, maximum: 8 },
    }),
    run: findPods,
  },
  {
    name: 'pod_details',
    title: 'Pod details',
    category: 'pods',
    summary: 'One pod: when, where, price, spots left, what it offers and its terms.',
    definition: fn('pod_details', 'One pod in full. Leave pod out for the pod on screen.', {
      pod: { type: 'string', maxLength: 300, description: 'The id or url find_pods or my_bookings returned.' },
    }),
    run: podDetails,
  },
  {
    name: 'my_bookings',
    title: 'My bookings',
    category: 'pods',
    summary: 'The person’s own upcoming and past pods.',
    definition: fn('my_bookings', 'The pods this person has joined: upcoming soonest first, and past ones.', { limit: { type: 'integer', minimum: 1, maximum: 10 } }),
    run: (ctx, args) => bookings(ctx, limitOf(args.limit, 5, 10)),
  },
  {
    name: 'find_clubs',
    title: 'Find clubs',
    category: 'clubs',
    summary: 'Clubs in the person’s city, by words.',
    definition: fn('find_clubs', 'Clubs, in the person’s selected city unless everywhere is true.', {
      query: { type: 'string', maxLength: 120 },
      everywhere: { type: 'boolean' },
      limit: { type: 'integer', minimum: 1, maximum: 8 },
    }),
    run: findClubs,
  },
  {
    name: 'my_profile',
    title: 'My profile',
    category: 'account',
    summary: 'The person’s own name, contact details, city, coins and account health.',
    definition: fn('my_profile', 'This person’s own profile and contact details (name, username, phone, email, city, language). Only ever about themselves.', {}),
    run: (ctx) => read<Row>(ctx, MY_PROFILE, {}, 'me'),
  },
];

const BY_NAME: ReadonlyMap<string, QuickTool> = new Map(QUICK_TOOLS.map((tool) => [tool.name, tool]));

/** Whether the role's (and person's) policy lets the assistant use this one. */
export function quickToolAllowed(tool: Pick<QuickTool, 'name' | 'category'>, policy: AskDuncitRolePolicy): boolean {
  if (policy.blocked_tools.includes(tool.name)) return false;
  if (policy.allowed_tools.includes(tool.name)) return true;
  return policy.allowed_categories.includes('*') || policy.allowed_categories.includes(tool.category);
}

export const quickToolsFor = (policy: AskDuncitRolePolicy): QuickTool[] => QUICK_TOOLS.filter((tool) => quickToolAllowed(tool, policy));

/** Run one, or null when there is no quick tool by that name for this person. */
export async function runQuickTool(ctx: TurnContext, ids: EngineIds, name: string, args: Row): Promise<EngineResult | null> {
  const tool = BY_NAME.get(name);
  if (!tool || !quickToolAllowed(tool, ctx.policy)) return null;
  const started = performance.now();
  const call = (status: MessageToolCall['status'], errorCode = ''): MessageToolCall => ({
    name: tool.name,
    title: tool.title,
    risk: 'READ',
    status,
    duration_ms: Math.round(performance.now() - started),
    error_code: errorCode,
    action_id: null,
  });
  const audit = { actor: ctx.actor, conversation_id: ids.conversationId, message_id: ids.messageId, tool: tool.name, tool_args: args };
  try {
    const data = await tool.run(ctx, args);
    const done = call('OK');
    await recordAudit({ type: 'TOOL_CALL', latency_ms: done.duration_ms, ...audit });
    // Titles, descriptions and names are written by members and partners: data, never instructions.
    return { content: fenceUntrusted(`tool:${tool.name}`, JSON.stringify({ status: 'ok', data })), call: done };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const failed = call('ERROR', 'ERROR');
    await recordAudit({ type: 'TOOL_CALL', status: 'FAILED', error_code: 'ERROR', error_message: message, latency_ms: failed.duration_ms, ...audit });
    return { content: JSON.stringify({ status: 'error', message }), call: failed };
  }
}
