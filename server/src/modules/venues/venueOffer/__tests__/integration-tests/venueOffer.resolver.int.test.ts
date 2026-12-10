/**
 * The offer API's moves reach the service with the round the client read —
 * each resolver called directly, as the authenticated host or venue owner.
 */
jest.mock('../../venueOffer.service', () => ({
  venueOfferService: {
    preview: jest.fn().mockResolvedValue('preview'),
    counterPreview: jest.fn().mockResolvedValue('counterPreview'),
    hostCounterPreview: jest.fn().mockResolvedValue('hostCounterPreview'),
    hostAcceptPreview: jest.fn().mockResolvedValue('hostAcceptPreview'),
    forPod: jest.fn().mockResolvedValue('forPod'),
    counter: jest.fn().mockResolvedValue('counter'),
    hostAccept: jest.fn().mockResolvedValue('hostAccept'),
    hostReject: jest.fn().mockResolvedValue(true),
    hostCounter: jest.fn().mockResolvedValue('hostCounter'),
  },
}));
jest.mock('@modules/venues/venueSlot/venueSlot.service', () => ({
  venueSlotService: { approveRequest: jest.fn().mockResolvedValue('approved'), declineRequest: jest.fn().mockResolvedValue('declined') },
}));
jest.mock('../../venueOffer.revise', () => ({
  venueOfferReviseService: {
    editPreview: jest.fn().mockResolvedValue('editPreview'),
    editCounter: jest.fn().mockResolvedValue('editCounter'),
    withdrawCounter: jest.fn().mockResolvedValue('withdrawCounter'),
  },
}));

import { makeContext } from '@test/harness';
import { venueOfferResolvers } from '../../venueOffer.resolver';
import { venueSlotResolvers } from '../../../venueSlot/venueSlot.resolver';
import { venueOfferService } from '../../venueOffer.service';
import { venueOfferReviseService } from '../../venueOffer.revise';
import { venueSlotService } from '@modules/venues/venueSlot/venueSlot.service';
import { settingsService } from '@modules/platform/settings/settings.service';

const ctx = makeContext({ id: 'user-1' });
const terms = { model: 'PER_GUEST', rate: 600, min_guests: 8, offerings: ['Projector'] };
type Resolver = (p: unknown, a: unknown, c: unknown) => unknown;
const query = (name: string) => (venueOfferResolvers.Query as Record<string, Resolver>)[name];
const mutation = (name: string) => (venueOfferResolvers.Mutation as Record<string, Resolver>)[name];

describe('venue offer resolvers', () => {
  it("price Create Pod's offer from the venue's own minimum, as the offer it sends will be — a free venue included", async () => {
    const offer = { start_at: 's', end_at: 'e', pax: 20, model: 'PER_GUEST', rate: 500 };
    await expect(query('venueOfferQuote')({}, { venue_id: 'venue-1', offer }, ctx)).resolves.toBe('preview');
    // Opening offers may be FREE, are priced at the venue's minimum and held to
    // the host's terms: the preview is asked for all three. No host named (an
    // older app build): the venue's own pricing switches, then Finance's.
    // No pod terms sent (an older build): no payout is worked out; it would be the caller's own.
    expect(venueOfferService.preview).toHaveBeenCalledWith('venue-1', offer, undefined, {
      atVenueMinimum: true,
      allowFree: true,
      hostTerms: true,
      hostUserId: null,
      podTerms: null,
      payoutHostId: 'user-1',
    });
  });

  it("works out the payout for the pod's host from Create Pod's ticket price and minimum paid guests", async () => {
    const offer = { start_at: 's', end_at: 'e', pax: 20, model: 'PER_GUEST', rate: 500 };
    const pod_terms = { ticket_price: 700, min_paid_guests: 8 };
    await query('venueOfferQuote')({}, { venue_id: 'venue-1', offer, pod_terms }, ctx);
    expect(venueOfferService.preview).toHaveBeenLastCalledWith(
      'venue-1',
      offer,
      undefined,
      expect.objectContaining({ podTerms: { ...pod_terms, pod_type: 'PAID' }, payoutHostId: 'user-1' })
    );
    // Staff pricing a host's pod: the payout is that host's. A free ask makes a free pod.
    const staff = makeContext({ id: 'staff-1', roles: ['SUPER_ADMIN'] });
    await query('venueOfferQuote')({}, { venue_id: 'venue-1', offer: { ...offer, model: 'FREE' }, host_user_id: 'host-2', pod_terms }, staff);
    expect(venueOfferService.preview).toHaveBeenLastCalledWith(
      'venue-1',
      { ...offer, model: 'FREE' },
      undefined,
      expect.objectContaining({ podTerms: { ...pod_terms, pod_type: 'FREE' }, payoutHostId: 'host-2' })
    );
  });

  describe("pricing Create Pod's offer with a host's switches (host_user_id)", () => {
    const offer = { start_at: 's', end_at: 'e', pax: 20, model: 'FLAT', rate: 1000 };
    const quoteFor = (hostUserId: string, caller: ReturnType<typeof makeContext>) =>
      query('venueOfferQuote')({}, { venue_id: 'venue-1', offer, host_user_id: hostUserId }, caller);

    it('lets a host price the offer with their own switches', async () => {
      await expect(quoteFor('user-1', ctx)).resolves.toBe('preview');
      expect(venueOfferService.preview).toHaveBeenCalledWith('venue-1', offer, undefined, expect.objectContaining({ hostUserId: 'user-1' }));
    });

    it.each([['HOST'], ['USER'], ['FINANCE_MANAGER'], ['ALL_VENUES_ACCESS'], ['ALL_CLUBS_ACCESS']])(
      "refuses a %s caller another host's switches, before anything is priced",
      (role) => {
        expect(() => quoteFor('host-2', makeContext({ id: 'user-1', roles: [role] }))).toThrow(
          expect.objectContaining({ extensions: expect.objectContaining({ code: 'FORBIDDEN' }) })
        );
        expect(venueOfferService.preview).not.toHaveBeenCalled();
      }
    );

    it.each([['ALL_PODS_ACCESS'], ['SUPER_ADMIN'], ['CITY_ADMIN'], ['ZONAL_ADMIN'], ['CLUB_ADMIN']])(
      "lets pod staff and club admins (%s) creating a pod for a host price it with that host's switches",
      async (role) => {
        await expect(quoteFor('host-2', makeContext({ id: 'staff-1', roles: [role] }))).resolves.toBe('preview');
        expect(venueOfferService.preview).toHaveBeenCalledWith('venue-1', offer, undefined, expect.objectContaining({ hostUserId: 'host-2' }));
      }
    );

    it('turns a signed-out caller away', () => {
      expect(() => quoteFor('host-2', makeContext(null))).toThrow(
        expect.objectContaining({ extensions: expect.objectContaining({ code: 'UNAUTHENTICATED' }) })
      );
    });
  });

  it('price a host’s counter-back for its pod', async () => {
    await expect(query('hostCounterQuote')({}, { pod_id: 'pod-1', terms }, ctx)).resolves.toBe('hostCounterPreview');
    expect(venueOfferService.hostCounterPreview).toHaveBeenCalledWith('user-1', 'pod-1', terms, undefined);
    const pod_terms = { ticket_price: 650 };
    await query('hostCounterQuote')({}, { pod_id: 'pod-1', terms, pod_terms }, ctx);
    expect(venueOfferService.hostCounterPreview).toHaveBeenLastCalledWith('user-1', 'pod-1', terms, pod_terms);
  });

  it('checks whether the host can accept the venue’s counter with their pod terms, for the caller', async () => {
    const pod_terms = { min_paid_guests: 6 };
    await expect(query('hostAcceptQuote')({}, { pod_id: 'pod-1', pod_terms }, ctx)).resolves.toBe('hostAcceptPreview');
    expect(venueOfferService.hostAcceptPreview).toHaveBeenCalledWith('user-1', 'pod-1', pod_terms);
    expect(() => query('hostAcceptQuote')({}, { pod_id: 'pod-1' }, makeContext(null))).toThrow(
      expect.objectContaining({ extensions: expect.objectContaining({ code: 'UNAUTHENTICATED' }) })
    );
  });

  it('send each move with the round that was read', async () => {
    await mutation('counterVenueOffer')({}, { slot_id: 'slot-1', terms, note: 'Veg only', round: 1 }, ctx);
    expect(venueOfferService.counter).toHaveBeenCalledWith('user-1', 'slot-1', terms, 'Veg only', 1);
    await mutation('counterVenueOfferAsHost')({}, { pod_id: 'pod-1', terms, note: 'Halfway?', round: 2 }, ctx);
    expect(venueOfferService.hostCounter).toHaveBeenCalledWith('user-1', 'pod-1', terms, 'Halfway?', 2, undefined);
    await mutation('acceptVenueCounterOffer')({}, { pod_id: 'pod-1', round: 3 }, ctx);
    expect(venueOfferService.hostAccept).toHaveBeenCalledWith('user-1', 'pod-1', 3, undefined);
    // The host's pod terms ride along with the move.
    const pod_terms = { ticket_price: 900, min_paid_guests: 10 };
    await mutation('counterVenueOfferAsHost')({}, { pod_id: 'pod-1', terms, note: null, round: 4, pod_terms }, ctx);
    expect(venueOfferService.hostCounter).toHaveBeenLastCalledWith('user-1', 'pod-1', terms, null, 4, pod_terms);
    await mutation('acceptVenueCounterOffer')({}, { pod_id: 'pod-1', round: 5, pod_terms }, ctx);
    expect(venueOfferService.hostAccept).toHaveBeenLastCalledWith('user-1', 'pod-1', 5, pod_terms);
    await mutation('rejectVenueCounterOffer')({}, { pod_id: 'pod-1', reason: 'No', round: 3 }, ctx);
    expect(venueOfferService.hostReject).toHaveBeenCalledWith('user-1', 'pod-1', 'No', 3);
  });

  it('price, save and withdraw an edit of the caller’s own counter, with the round that was read', async () => {
    await expect(query('editCounterQuote')({}, { pod_id: 'pod-1', terms }, ctx)).resolves.toBe('editPreview');
    expect(venueOfferReviseService.editPreview).toHaveBeenCalledWith('user-1', 'pod-1', terms);
    await expect(mutation('editVenueOfferCounter')({}, { pod_id: 'pod-1', terms, note: 'Flat is simpler', round: 3 }, ctx)).resolves.toBe(
      'editCounter'
    );
    expect(venueOfferReviseService.editCounter).toHaveBeenCalledWith('user-1', 'pod-1', terms, 'Flat is simpler', 3);
    await expect(mutation('withdrawVenueOfferCounter')({}, { pod_id: 'pod-1', round: 4 }, ctx)).resolves.toBe('withdrawCounter');
    expect(venueOfferReviseService.withdrawCounter).toHaveBeenCalledWith('user-1', 'pod-1', 4);
  });

  it('turn a signed-out caller away before a counter is touched', async () => {
    const anonymous = makeContext(null);
    const unauthenticated = expect.objectContaining({ extensions: expect.objectContaining({ code: 'UNAUTHENTICATED' }) });
    expect(() => mutation('withdrawVenueOfferCounter')({}, { pod_id: 'pod-1', round: 4 }, anonymous)).toThrow(unauthenticated);
    expect(() => query('editCounterQuote')({}, { pod_id: 'pod-1', terms }, anonymous)).toThrow(unauthenticated);
    expect(venueOfferReviseService.withdrawCounter).not.toHaveBeenCalled();
    expect(venueOfferReviseService.editPreview).not.toHaveBeenCalled();
  });

  it('tell every offer the counters each side may make, reading Pod Settings once per request', async () => {
    const countersPerSide = venueOfferResolvers.VenueBookingOffer.counters_per_side;
    const request = makeContext({ id: 'user-1' });
    await expect(countersPerSide({}, {}, request)).resolves.toBe(3);

    await settingsService.updateAppSettings({ venue_offer_max_counters: 10 });
    // The same request keeps the value it read for its first offer; the next request reads the new one.
    await expect(countersPerSide({}, {}, request)).resolves.toBe(3);
    await expect(countersPerSide({}, {}, makeContext({ id: 'user-1' }))).resolves.toBe(5);
  });

  it('give a free venue, and any offer on a free pod, no counters at all — the venue accepts or declines', async () => {
    const countersPerSide = venueOfferResolvers.VenueBookingOffer.counters_per_side;
    const request = makeContext({ id: 'user-1' });
    await expect(countersPerSide({ model: 'FREE', free_pod: false }, {}, request)).resolves.toBe(0);
    await expect(countersPerSide({ model: 'FLAT', free_pod: true }, {}, request)).resolves.toBe(0);
    // A priced offer on a paid pod still reads Pod Settings.
    await expect(countersPerSide({ model: 'FLAT', free_pod: false }, {}, request)).resolves.toBeGreaterThan(0);
  });

  it('send the venue’s accept and decline with the round that was read', async () => {
    const slotMutation = (name: string) => (venueSlotResolvers.Mutation as Record<string, Resolver>)[name];
    await slotMutation('approveVenueSlotRequest')({}, { slot_id: 'slot-1', round: 4 }, ctx);
    expect(venueSlotService.approveRequest).toHaveBeenCalledWith('user-1', 'slot-1', 4);
    await slotMutation('declineVenueSlotRequest')({}, { slot_id: 'slot-1', reason: 'Full', round: 4 }, ctx);
    expect(venueSlotService.declineRequest).toHaveBeenCalledWith('user-1', 'slot-1', 'Full', 4);
  });
});
