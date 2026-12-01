import { GraphQLError, parse, type DocumentNode } from 'graphql';
import { z } from 'zod';
import { podLiveEnd } from '@modules/pods/pod/pod.lifecycle';
import { PRODUCT_VISIBILITY_FLAG } from '@modules/platform/settings/featureFlag.gate';
import { endpointsForCategory } from '../../catalog/endpoints';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { defineTool } from '../define';
import type { ToolContext } from '../tool.types';
import {
  podPageBookingOpen,
  podPageChat,
  podPagePhase,
  podPageRent,
  podPageShop,
  podPageStats,
  type PodPageChat,
  type PodPagePod,
  type PodPageRentals,
} from './pod-page.state';

/**
 * pods_page_state — what a pod's details page shows right now, in one call: the
 * same reads mWeb and the app make, as the signed-in person, judged by the rules
 * in pod-page.state.ts. Read alone, `pods_pod` says a finished pod still has 14
 * seats and 5 mugs; the page says neither, and neither should an agent.
 */

const POD_FIELDS = `
  id pod_id club_slug pod_title pod_type pod_amount pod_date_time pod_end_date_time completed_at
  no_of_spots seats_taken products_enabled
  product_requests { product_id product_name unit_cost available_count }
`;

export const POD_PAGE_BY_ID = parse(`query McpPodPage($pod_doc_id: ID!) { pod(pod_doc_id: $pod_doc_id) { ${POD_FIELDS} } }`);

export const POD_PAGE_BY_SLUGS = parse(
  `query McpPodPageBySlugs($club_slug: String!, $pod_slug: String!) { podBySlugs(club_slug: $club_slug, pod_slug: $pod_slug) { ${POD_FIELDS} } }`
);

export const POD_PAGE_RENT = parse(/* GraphQL */ `
  query McpPodPageRent($pod_id: ID!) {
    podRentals(pod_id: $pod_id) {
      open
      closed_reason
      hours
      currency_symbol
      items {
        id
        name
        unit
        rate
        deposit
        available
        per_guest_limit
      }
    }
    publicRentalSettings {
      booking_cutoff_hours
    }
  }
`);

export const POD_PAGE_FLAGS = parse(/* GraphQL */ `
  query McpPodPageFlags {
    publicFeatureFlags {
      key
      enabled
    }
  }
`);

/** The room's facts only: what people wrote in it is not this tool's business. */
export const POD_PAGE_CHAT = parse(/* GraphQL */ `
  query McpPodPageChat($pod_id: ID!) {
    chatPreview(pod_id: $pod_id, limit: 1) {
      total_count
      is_member
      closed
    }
  }
`);

/** The gateway and every connector that lists the pod tools, the member and partner apps included. */
export const POD_PAGE_LISTING: readonly string[] = [GATEWAY_ENDPOINT, ...endpointsForCategory('pods')];

/** How an agent talks about a pod that is over — the way its page does. */
export const POD_PAGE_RULE =
  'Pods that are over: read pods_page_state before you describe a pod or offer to book, sell or rent anything on it, and show its headings, notes and stats as given. When is_expired is true, say how many joined ("Joined — 1 of 15") and never that they attended (a joined seat is a booking, not a check-in); list its products and rentals only as what was on offer, with prices and no stock or deposit; say its chat is closed; and never book it, rent from it or add its products to a cart. A pod that has only started (ONGOING) is not over and can still be booked.';

const slug = z.string().min(1).max(200).optional();

const schema = z
  .object({
    pod_doc_id: z.string().min(1).max(64).optional().describe("The pod's id. Leave the slugs out with it."),
    club_slug: slug.describe("With pod_slug: the club's part of the pod's page link, /club/<club_slug>/pod/<pod_slug>."),
    pod_slug: slug.describe("With club_slug: the pod's part of its page link."),
  })
  .strict()
  .refine((args) => (args.pod_doc_id ? !args.club_slug && !args.pod_slug : Boolean(args.club_slug && args.pod_slug)), {
    message: 'Pass either pod_doc_id, or club_slug with pod_slug.',
  });

async function readPod(context: ToolContext, args: z.infer<typeof schema>): Promise<PodPagePod> {
  const { pod_doc_id, club_slug, pod_slug } = args;
  const { data, errors } = pod_doc_id
    ? await context.execute(POD_PAGE_BY_ID, { pod_doc_id })
    : await context.execute(POD_PAGE_BY_SLUGS, { club_slug, pod_slug });
  const pod = (pod_doc_id ? data?.pod : data?.podBySlugs) as PodPagePod | null | undefined;
  if (pod) return pod;
  const first = errors?.[0];
  if (first) throw new GraphQLError(first.message, { extensions: { code: first.extensions?.code ?? 'GRAPHQL_ERROR' } });
  throw new GraphQLError('Pod not found', { extensions: { code: 'NOT_FOUND' } });
}

interface Unavailable {
  part: string;
  reason: string;
}

/** One part of the page. A part that cannot be read is named with its reason, never passed off as empty. */
async function readPart<T>(
  context: ToolContext,
  part: string,
  document: DocumentNode,
  variables: Record<string, unknown>,
  unavailable: Unavailable[]
): Promise<T | null> {
  const { data, errors } = await context.execute(document, variables);
  if (data) return data as T;
  unavailable.push({ part, reason: errors?.[0]?.message ?? 'It could not be read.' });
  return null;
}

interface RentPart {
  podRentals: PodPageRentals;
  publicRentalSettings: { booking_cutoff_hours: number };
}

interface FlagsPart {
  publicFeatureFlags: ReadonlyArray<{ key: string; enabled: boolean }>;
}

interface ChatPart {
  chatPreview: PodPageChat;
}

export const podPageTool = defineTool({
  name: 'pods_page_state',
  title: "What a pod's page shows",
  description: [
    '[Pods · Read-only] What one pod’s details page shows right now, the same on mWeb and in the app: its phase (UPCOMING, ONGOING or PREVIOUS), whether it is over (is_expired) and can still be booked, its stats, its Pod Shop and Pod Rent lists, and its chat.',
    POD_PAGE_RULE,
    'A part that could not be read is null and named in unavailable. Runs the page’s own queries with your own permissions; never changes anything.',
  ].join(' '),
  category: 'pods',
  listedOn: POD_PAGE_LISTING,
  schema,
  async run(context, args) {
    const pod = await readPod(context, args);
    const now = Date.now();
    const phase = podPagePhase(pod, now);
    const isExpired = phase === 'PREVIOUS';
    const unavailable: Unavailable[] = [];
    const pod_id = pod.id;
    const [rent, flags, chat] = await Promise.all([
      readPart<RentPart>(context, 'rent', POD_PAGE_RENT, { pod_id }, unavailable),
      readPart<FlagsPart>(context, 'shop', POD_PAGE_FLAGS, {}, unavailable),
      readPart<ChatPart>(context, 'chat', POD_PAGE_CHAT, { pod_id }, unavailable),
    ]);
    const productsOn = flags?.publicFeatureFlags.some((flag) => flag.key === PRODUCT_VISIBILITY_FLAG && flag.enabled) ?? false;
    return {
      pod: {
        id: pod.id,
        pod_slug: pod.pod_id,
        club_slug: pod.club_slug,
        title: pod.pod_title,
        type: pod.pod_type,
        ticket_price: pod.pod_amount,
        starts_at: pod.pod_date_time,
        ends_at: podLiveEnd(pod)?.toISOString() ?? null,
      },
      phase,
      is_expired: isExpired,
      booking_open: podPageBookingOpen(pod, now),
      stats: podPageStats(pod, isExpired),
      shop: podPageShop(pod, isExpired, productsOn),
      rent: rent && podPageRent(rent.podRentals, rent.publicRentalSettings.booking_cutoff_hours, isExpired),
      chat: chat && podPageChat(chat.chatPreview, isExpired),
      currency_symbol: rent?.podRentals.currency_symbol ?? null,
      unavailable,
    };
  },
});
