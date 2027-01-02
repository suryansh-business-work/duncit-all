/**
 * A host's offer whose money carries paise, read back through the real GraphQL
 * schema. The slot's money fields are Int: sent unrounded, one such request
 * failed the whole query and the venue owner's booking requests showed nothing
 * while the pod waited for their approval.
 *
 * Finance's defaults apply — Duncit's 10% commission sits inside the offered
 * price — so a flat ₹999 pays the venue ₹899.10.
 */
import { signToken, startTestServer, type TestServer } from '@test/harness';
import { placeOffer, seedWorld, stubOfferMessages, type OfferMessages } from '../../../venueOffer/__tests__/integration-tests/offerWorld.fixture';

jest.setTimeout(30_000);

let server: TestServer;
let messages: OfferMessages;

beforeAll(async () => {
  server = await startTestServer();
});

afterAll(async () => {
  await server.stop();
});

beforeEach(() => {
  messages = stubOfferMessages();
});

afterEach(() => {
  jest.restoreAllMocks();
});

const INBOX = `
  query Inbox {
    venueSlotRequestCount
    venueSlotRequests { slot_id price overtime_rate offer { rate quote { venue_payout } } }
  }
`;

interface Money {
  price: number;
  overtime_rate: number;
}

interface Inbox {
  venueSlotRequestCount: number;
  venueSlotRequests: Array<Money & { slot_id: string; offer: { rate: number; quote: { venue_payout: number } } }>;
}

describe('booking requests whose offer money carries paise', () => {
  it.each([
    { model: 'FLAT' as const, rate: 999, payout: 899.1, price: 899, overtime: 0 },
    // Two hours at ₹450.50: the hourly rate itself is not a whole rupee either.
    { model: 'PER_HOUR' as const, rate: 450.5, payout: 810.9, price: 811, overtime: 451 },
  ])('lists a $model offer in the inbox, its decision page and the calendar', async ({ model, rate, payout, price, overtime }) => {
    const world = await seedWorld();
    const slotId = await placeOffer(messages, world, { model, rate });
    const owner = server.client(signToken({ id: world.ownerId }));

    const inbox = await owner.request<Inbox>(INBOX);
    expect(inbox.venueSlotRequestCount).toBe(1);
    expect(inbox.venueSlotRequests).toEqual([
      { slot_id: slotId, price, overtime_rate: overtime, offer: { rate, quote: { venue_payout: payout } } },
    ]);

    const { venueSlotDecision } = await owner.request<{ venueSlotDecision: Money }>(
      `query Decision($id: ID!) { venueSlotDecision(slot_id: $id) { price overtime_rate } }`,
      { id: slotId }
    );
    expect(venueSlotDecision).toEqual({ price, overtime_rate: overtime });

    const { venueSlots } = await owner.request<{ venueSlots: Money[] }>(
      `query Calendar($id: ID!) { venueSlots(venue_id: $id) { price overtime_rate } }`,
      { id: world.venueId }
    );
    expect(venueSlots).toEqual([{ price, overtime_rate: overtime }]);
  });
});
