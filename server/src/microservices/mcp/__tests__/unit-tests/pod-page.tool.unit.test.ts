import { GraphQLError, print, validate, type DocumentNode } from 'graphql';
import { resolvers, typeDefsByModule } from '@modules/index';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { endpointsForCategory } from '../../catalog/endpoints';
import { ToolInputError } from '../../execute/validate';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import {
  podPageTool,
  POD_PAGE_BY_ID,
  POD_PAGE_BY_SLUGS,
  POD_PAGE_CHAT,
  POD_PAGE_FLAGS,
  POD_PAGE_RENT,
  POD_PAGE_RULE,
} from '../../tools/pods/pod-page.tool';
import { toolContext, type FakeContext } from './fixtures';

/*
  pods_page_state: one read of what a pod's details page shows. It runs the
  page's own queries as the person and never reports a part it could not read as
  an empty one.
*/

registerCatalogSource({ typeDefsByModule, resolvers });

const NOW = Date.parse('2026-11-30T12:00:00.000Z');
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();

const POD = {
  id: '64b7f0c2a1e4c9d3f0a1b2c3',
  pod_id: 'sunday-run',
  club_slug: 'runners',
  pod_title: 'Sunday run',
  pod_type: 'PAID',
  pod_amount: 300,
  pod_date_time: at(-180),
  pod_end_date_time: at(-60),
  completed_at: null,
  no_of_spots: 15,
  seats_taken: 1,
  products_enabled: true,
  product_requests: [{ product_id: 'mug', product_name: 'Mug', unit_cost: 100, available_count: 5 }],
};
const LIVE = { ...POD, pod_date_time: at(-30), pod_end_date_time: at(60) };

const RENT = {
  podRentals: {
    open: false,
    closed_reason: 'CUTOFF',
    hours: 2,
    currency_symbol: 'Rs',
    items: [{ id: 'r1', name: 'Racket', unit: 'HOUR', rate: 50, deposit: 200, available: 6, per_guest_limit: 2 }],
  },
  publicRentalSettings: { booking_cutoff_hours: 0 },
};
const FLAGS = { publicFeatureFlags: [{ key: 'is_product_visible', enabled: true }] };
const CHAT = { chatPreview: { total_count: 0, is_member: false, closed: true } };
const REFUSED = { data: null, errors: [{ message: 'Access Denied', extensions: { code: 'FORBIDDEN' } }] };

type Answer = { data?: unknown; errors?: unknown[] };

let context: FakeContext;
let answers: Map<DocumentNode, Answer>;

const run = (args: Record<string, unknown> = { pod_doc_id: POD.id }) => podPageTool.run(context, args) as Promise<Record<string, unknown>>;
const refusal = (args: Record<string, unknown>) => run(args).catch((caught: unknown) => caught);

beforeEach(() => {
  jest.spyOn(Date, 'now').mockReturnValue(NOW);
  context = toolContext();
  answers = new Map<DocumentNode, Answer>([
    [POD_PAGE_BY_ID, { data: { pod: POD } }],
    [POD_PAGE_BY_SLUGS, { data: { podBySlugs: POD } }],
    [POD_PAGE_RENT, { data: RENT }],
    [POD_PAGE_FLAGS, { data: FLAGS }],
    [POD_PAGE_CHAT, { data: CHAT }],
  ]);
  context.execute.mockImplementation(async (document: DocumentNode) => answers.get(document));
});
afterEach(() => jest.restoreAllMocks());

describe('pods_page_state — what it is', () => {
  it('is a read on the gateway and every connector with the pod tools, the member app included', () => {
    expect(podPageTool).toMatchObject({ category: 'pods', risk: 'READ', confirm: false, outward: false });
    expect(podPageTool.listedOn).toEqual([GATEWAY_ENDPOINT, ...endpointsForCategory('pods')]);
    expect(podPageTool.listedOn).toEqual(expect.arrayContaining(['app', 'partners', 'pods', 'admin']));
  });

  it('tells the agent how a pod that is over is described', () => {
    expect(podPageTool.description).toContain(POD_PAGE_RULE);
    expect(POD_PAGE_RULE).toContain('"Joined — 1 of 15"');
  });

  it('runs only operations the real API has', () => {
    const { schema } = getCatalog();
    for (const document of [POD_PAGE_BY_ID, POD_PAGE_BY_SLUGS, POD_PAGE_RENT, POD_PAGE_FLAGS, POD_PAGE_CHAT]) {
      expect(validate(schema, document)).toEqual([]);
    }
  });

  it('reads the chat’s counts and never a message', () => {
    expect(print(POD_PAGE_CHAT)).not.toContain('messages');
  });
});

describe('pods_page_state — which pod', () => {
  it('reads it by id, then its rent, shop flag and chat', async () => {
    await run();
    expect(context.execute.mock.calls).toEqual([
      [POD_PAGE_BY_ID, { pod_doc_id: POD.id }],
      [POD_PAGE_RENT, { pod_id: POD.id }],
      [POD_PAGE_FLAGS, {}],
      [POD_PAGE_CHAT, { pod_id: POD.id }],
    ]);
  });

  it('reads it by the two slugs of its page link, and the rest by its id', async () => {
    expect(await run({ club_slug: 'runners', pod_slug: 'sunday-run' })).toMatchObject({ pod: { id: POD.id, title: 'Sunday run' } });
    expect(context.execute.mock.calls[0]).toEqual([POD_PAGE_BY_SLUGS, { club_slug: 'runners', pod_slug: 'sunday-run' }]);
    expect(context.execute).toHaveBeenCalledWith(POD_PAGE_RENT, { pod_id: POD.id });
  });

  it.each([
    ['no pod', {}],
    ['one slug of the two', { club_slug: 'runners' }],
    ['the other slug of the two', { pod_slug: 'sunday-run' }],
    ['an id and a slug', { pod_doc_id: POD.id, pod_slug: 'sunday-run' }],
    ['an id and both slugs', { pod_doc_id: POD.id, club_slug: 'runners', pod_slug: 'sunday-run' }],
    ['an empty id', { pod_doc_id: '' }],
    ['an id that is too long', { pod_doc_id: 'x'.repeat(65) }],
    ['a field it does not take', { pod_doc_id: POD.id, include_deleted: true }],
  ])('refuses %s before reading anything', async (_case, args) => {
    expect(await refusal(args)).toBeInstanceOf(ToolInputError);
    expect(context.execute).not.toHaveBeenCalled();
  });

  it('says when there is no such pod', async () => {
    answers.set(POD_PAGE_BY_ID, { data: { pod: null } });
    expect(await refusal({ pod_doc_id: POD.id })).toMatchObject({ message: 'Pod not found', extensions: { code: 'NOT_FOUND' } });
    expect(context.execute).toHaveBeenCalledTimes(1);
  });

  it('passes the API’s own refusal on, with its code when it has one', async () => {
    answers.set(POD_PAGE_BY_ID, REFUSED);
    const refused = await refusal({ pod_doc_id: POD.id });
    expect(refused).toBeInstanceOf(GraphQLError);
    expect(refused).toMatchObject({ message: 'Access Denied', extensions: { code: 'FORBIDDEN' } });

    answers.set(POD_PAGE_BY_ID, { data: null, errors: [{ message: 'Timed out' }] });
    expect(await refusal({ pod_doc_id: POD.id })).toMatchObject({ message: 'Timed out', extensions: { code: 'GRAPHQL_ERROR' } });
  });
});

describe('pods_page_state — what the page shows', () => {
  it('a pod that is over: how many joined, what was on offer, a closed chat', async () => {
    expect(await run()).toEqual({
      pod: {
        id: POD.id,
        pod_slug: 'sunday-run',
        club_slug: 'runners',
        title: 'Sunday run',
        type: 'PAID',
        ticket_price: 300,
        starts_at: POD.pod_date_time,
        ends_at: POD.pod_end_date_time,
      },
      phase: 'PREVIOUS',
      is_expired: true,
      booking_open: false,
      stats: { joined: 1, capacity: 15, text: 'Joined — 1 of 15' },
      shop: { heading: 'What was on offer', open: false, products: [{ product_id: 'mug', name: 'Mug', price: 100 }] },
      rent: {
        heading: 'What was on offer',
        open: false,
        note: 'Renting closes when the pod starts',
        items: [{ item_id: 'r1', name: 'Racket', rate: 50, unit: 'HOUR' }],
      },
      chat: { action: 'POD_ENDED', note: 'Chat closed when the pod ended', messages: 0, closed: true },
      currency_symbol: 'Rs',
      unavailable: [],
    });
  });

  it('a pod that has only started is a live one: spots left, stock and deposits, and it can be booked', async () => {
    answers.set(POD_PAGE_BY_ID, { data: { pod: LIVE } });
    answers.set(POD_PAGE_CHAT, { data: { chatPreview: { total_count: 2, is_member: false, closed: false } } });
    expect(await run()).toMatchObject({
      phase: 'ONGOING',
      is_expired: false,
      booking_open: true,
      stats: { people_in: 1, spots_left: 14 },
      shop: { heading: 'Pod Shop', open: true, products: [{ available: 5 }] },
      rent: { heading: 'Pod Rent', pod_hours: 2, items: [{ available: 6, deposit: 200 }] },
      chat: { action: 'BOOK_POD' },
    });
  });

  it('gives the end the page counts by when the host set none, and none for a pod with no usable start', async () => {
    answers.set(POD_PAGE_BY_ID, { data: { pod: { ...LIVE, pod_end_date_time: null } } });
    expect(await run()).toMatchObject({ pod: { ends_at: at(-30 + 240) }, phase: 'ONGOING' });
    answers.set(POD_PAGE_BY_ID, { data: { pod: { ...LIVE, pod_date_time: 'soon', pod_end_date_time: null } } });
    expect(await run()).toMatchObject({ pod: { ends_at: null }, phase: 'UPCOMING', is_expired: false });
  });

  it.each([
    ['switched off', { publicFeatureFlags: [{ key: 'is_product_visible', enabled: false }] }],
    ['missing', { publicFeatureFlags: [{ key: 'phone_otp_verification', enabled: true }] }],
  ])('shows no shop while the products feature is %s, like the page', async (_case, flags) => {
    answers.set(POD_PAGE_FLAGS, { data: flags });
    expect(await run()).toMatchObject({ shop: null, unavailable: [] });
  });
});

describe('pods_page_state — a part that cannot be read', () => {
  it.each([
    ['rent', POD_PAGE_RENT, { rent: null, currency_symbol: null }],
    ['shop', POD_PAGE_FLAGS, { shop: null }],
    ['chat', POD_PAGE_CHAT, { chat: null }],
  ])('names the %s with its reason and still answers the rest', async (part, document, nothing) => {
    answers.set(document, REFUSED);
    expect(await run()).toMatchObject({ ...nothing, phase: 'PREVIOUS', unavailable: [{ part, reason: 'Access Denied' }] });
  });

  it('says so when the API gave no reason', async () => {
    answers.set(POD_PAGE_CHAT, { data: null });
    expect(await run()).toMatchObject({ chat: null, unavailable: [{ part: 'chat', reason: 'It could not be read.' }] });
  });
});
