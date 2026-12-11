import { useForm } from 'react-hook-form';
import { format } from 'date-fns';
import { renderHook } from '@testing-library/react-native';

import { useVenueCost } from '@/components/create-pod/CreatePodStepper/useVenueCost';
import { venueOfferOf, venueOfferPriceOf } from '@/components/create-pod/create-pod.form';
import {
  blankCreatePodForm,
  type CreatePodFormValues,
  type CreatePodVenue,
} from '@/components/create-pod/create-pod.types';
import { useOfferPayout } from '@/hooks/useOfferPayout';
import { useOfferQuote } from '@/hooks/useOfferQuote';
import { useVenueSlots } from '@/hooks/useVenueSlots';
import { useMeStore, type MeData } from '@/stores/me.store';
import { appFormatter } from '@/utils/app-formatter';

jest.mock('@/hooks/useOfferQuote', () => ({ useOfferQuote: jest.fn() }));
jest.mock('@/hooks/useVenueSlots', () => ({ useVenueSlots: jest.fn() }));
jest.mock('@/hooks/useOfferPayout', () => ({ useOfferPayout: jest.fn() }));
const mockPayout = useOfferPayout as jest.Mock;
const mockQuote = useOfferQuote as jest.Mock;
const mockSlots = useVenueSlots as jest.Mock;

const HOUR_MS = 3_600_000;
const typed = (hours: number) =>
  format(new Date(Date.now() + hours * HOUR_MS), appFormatter().dateTimeInputFormat);

const venue: CreatePodVenue = {
  id: 'v1',
  venue_name: 'Hall',
  capacity: 20,
  capacity_items: [{ label: 'Rooftop', capacity: 6 }],
  offer_min_guests: 8,
};

const breakdown = (pax: number, payout: number, fee: number) => ({
  model: 'PER_GUEST',
  rate: 300,
  pax,
  hours: 2,
  base: payout,
  rules: [],
  cleaning_fee: 0,
  pet_fee: 0,
  gst_pct: 0,
  taxes: 0,
  platform_fee_pct: 5,
  platform_fee: fee,
  venue_payout: payout,
  total: payout + fee,
  deposit: 0,
});

/** A per-guest offer for 20 spots in the 6-guest Rooftop space, with an ask. */
const offerValues: Partial<CreatePodFormValues> = {
  pod_mode: 'PHYSICAL',
  venue_id: 'v1',
  venue_space_label: 'Rooftop',
  pod_date_time_text: typed(24),
  pod_end_date_time_text: typed(26),
  no_of_spots_text: '20',
  venue_offer_model: 'PER_GUEST',
  venue_offer_rate: '300',
  venue_offer_offerings: 'Projector',
  venue_offer_note: 'Quiet please',
};

const idle = { quote: null, quoteMin: null, message: null, loading: false, error: null };

function useHarness(values: Partial<CreatePodFormValues>, venues: CreatePodVenue[] = [venue]) {
  const form = useForm<CreatePodFormValues>({
    defaultValues: { ...blankCreatePodForm, ...values },
  });
  return useVenueCost(form, venues);
}

const payoutState = { result: null, error: null, isLoading: true };

beforeEach(() => {
  mockQuote.mockReset().mockReturnValue(idle);
  mockSlots.mockReset().mockReturnValue({ slots: [], isLoading: false });
  mockPayout.mockReset().mockReturnValue(payoutState);
  useMeStore.setState({ data: undefined });
});

describe('venueOfferPriceOf', () => {
  it('prices the offer without its points or note, which the offer itself carries', () => {
    const values = { ...blankCreatePodForm, ...offerValues };
    const priced = venueOfferPriceOf(values);
    expect(priced).toEqual(
      expect.objectContaining({ space_label: 'Rooftop', pax: 20, model: 'PER_GUEST', rate: 300 }),
    );
    expect(priced).not.toHaveProperty('offerings');
    expect(priced).not.toHaveProperty('note');
    expect(venueOfferOf(values)).toEqual(
      expect.objectContaining({ offerings: ['Projector'], note: 'Quiet please' }),
    );
  });

  it('is null until the offer is complete', () => {
    expect(venueOfferPriceOf({ ...blankCreatePodForm, ...offerValues, venue_offer_rate: '' })).toBe(
      null,
    );
  });
});

describe('useVenueCost', () => {
  it('asks the quote without the ask, and floors an offer at the minimum the space allows', () => {
    const { result } = renderHook(() => useHarness(offerValues));
    const [venueId, asked] = mockQuote.mock.calls.at(-1) ?? [];
    expect(venueId).toBe('v1');
    expect(asked).not.toHaveProperty('offerings');
    // The venue takes 8, but the Rooftop holds only 6.
    expect(result.current.offerMinGuests).toBe(6);
    expect(result.current.bookedCapacity).toBe(6);
    expect(result.current.amount).toBeNull();
    expect(result.current.offerEarnings).toBeNull();
    expect(mockSlots).toHaveBeenLastCalledWith('', '');
  });

  it("sends the offer's money at both ends of its guests once it is priced", () => {
    mockQuote.mockReturnValue({
      ...idle,
      quote: breakdown(20, 6000, 300),
      quoteMin: breakdown(6, 1800, 90),
    });
    const { result } = renderHook(() => useHarness(offerValues));
    expect(result.current.amount).toBe(6300);
    expect(result.current.offerEarnings).toEqual({
      venue_amount: 6000,
      venue_commission_on_top: 300,
      // The offer's model and its two-hour window pick the venue's minimum business.
      venue_offer_model: 'PER_GUEST',
      venue_hours: 2,
      min_spots: 6,
      venue_amount_at_min: 1800,
      venue_commission_on_top_at_min: 90,
    });
  });

  it('sends only the one end while no low-end price or spots are known', () => {
    mockQuote.mockReturnValue({ ...idle, quote: breakdown(20, 6000, 300), quoteMin: null });
    const { result } = renderHook(() => useHarness({ ...offerValues, no_of_spots_text: '' }));
    expect(result.current.offerEarnings).toEqual({
      venue_amount: 6000,
      venue_commission_on_top: 300,
      venue_offer_model: 'PER_GUEST',
      venue_hours: 2,
    });
  });

  it('sends only the one end when the venue names no minimum below the spots', () => {
    const quote = breakdown(20, 6000, 300);
    mockQuote.mockReturnValue({ ...idle, quote, quoteMin: quote });
    const { result } = renderHook(() => useHarness(offerValues));
    expect(result.current.offerEarnings).toEqual({
      venue_amount: 6000,
      venue_commission_on_top: 300,
      venue_offer_model: 'PER_GUEST',
      venue_hours: 2,
    });
  });

  it('names a free ask FREE, so the venue holds it to no minimum business', () => {
    mockQuote.mockReturnValue({ ...idle, quote: breakdown(20, 0, 0), quoteMin: null });
    const { result } = renderHook(() =>
      useHarness({ ...offerValues, venue_offer_model: 'FREE', venue_offer_rate: '' }),
    );
    expect(result.current.offerEarnings).toMatchObject({
      venue_amount: 0,
      venue_offer_model: 'FREE',
      venue_hours: 2,
    });
  });

  it('prices a held slot by its own price and capacity, with no offer and no minimum', () => {
    mockSlots.mockReturnValue({
      slots: [{ id: 's1', price: 400, capacity: 12 }],
      isLoading: false,
    });
    const { result } = renderHook(() =>
      useHarness({ ...offerValues, venue_slot_id: 's1', partner_request_id: 'r1' }),
    );
    expect(mockSlots).toHaveBeenLastCalledWith('v1', 'r1');
    expect(mockQuote).toHaveBeenLastCalledWith('v1', null, null);
    expect(result.current).toEqual(
      expect.objectContaining({
        amount: 400,
        bookedCapacity: 12,
        offerMinGuests: 0,
        offerEarnings: null,
      }),
    );
    // A held slot sends no offer, so no payout is asked for it.
    expect(result.current.venueQuote.payout).toBeNull();
  });

  it('reads no price for a held slot that is no longer listed', () => {
    const { result } = renderHook(() => useHarness({ ...offerValues, venue_slot_id: 'gone' }));
    expect(result.current.amount).toBeNull();
    expect(result.current.bookedCapacity).toBeUndefined();
  });

  it('names no minimum for a Pod Request still picking its slot, or a virtual pod', () => {
    const request = renderHook(() => useHarness({ ...offerValues, partner_request_id: 'r1' }));
    expect(request.result.current.offerMinGuests).toBe(0);
    const virtual = renderHook(() => useHarness({ ...offerValues, pod_mode: 'VIRTUAL' }));
    expect(virtual.result.current.offerMinGuests).toBe(0);
    expect(mockQuote).toHaveBeenLastCalledWith('', null, null);
  });

  it("asks the host's own payout with the ticket price and the minimum paid guests typed", () => {
    useMeStore.setState({ data: { me: { user_id: 'host-1' } as unknown as MeData['me'] } });
    const paid = { ...offerValues, pod_amount_text: '500', min_paid_guests_text: ' 8 ' };
    const { result } = renderHook(() => useHarness(paid));
    expect(mockPayout).toHaveBeenLastCalledWith(
      {
        venue_id: 'v1',
        offer: venueOfferPriceOf({ ...blankCreatePodForm, ...paid }),
        host_user_id: 'host-1',
        pod_terms: { ticket_price: 500, min_paid_guests: 8 },
      },
      expect.any(String),
    );
    expect(result.current.venueQuote).toEqual(expect.objectContaining({ payout: payoutState }));
  });

  it('asks it with the ticket price alone while no minimum is typed', () => {
    renderHook(() => useHarness({ ...offerValues, pod_amount_text: '500' }));
    const [vars] = mockPayout.mock.calls.at(-1) ?? [];
    expect(vars.pod_terms).toEqual({ ticket_price: 500 });
  });

  it.each<[string, Partial<CreatePodFormValues>]>([
    ['no ticket price yet', {}],
    ['a minimum out of range', { pod_amount_text: '500', min_paid_guests_text: '20' }],
    ['a free pod', { pod_amount_text: '500', pod_type: 'FREE' }],
    ['a free venue', { pod_amount_text: '500', venue_offer_model: 'FREE', venue_offer_rate: '' }],
    ['an incomplete offer', { pod_amount_text: '500', venue_offer_rate: '' }],
    ['a Pod Request', { pod_amount_text: '500', partner_request_id: 'r1' }],
  ])('asks no payout for %s', (_name, over) => {
    renderHook(() => useHarness({ ...offerValues, ...over }));
    expect(mockPayout).toHaveBeenLastCalledWith(null, expect.any(String));
  });

  it("still asks it for a venue missing from the list, which it cannot read as the host's own", () => {
    useMeStore.setState({ data: { me: { user_id: 'host-1' } as unknown as MeData['me'] } });
    renderHook(() => useHarness({ ...offerValues, pod_amount_text: '500', venue_id: 'gone' }));
    const [vars] = mockPayout.mock.calls.at(-1) ?? [];
    expect(vars).toEqual(expect.objectContaining({ venue_id: 'gone', host_user_id: 'host-1' }));
  });

  it("asks no payout at the host's own venue — there is no other side to agree with", () => {
    useMeStore.setState({ data: { me: { user_id: 'host-1' } as unknown as MeData['me'] } });
    renderHook(() =>
      useHarness({ ...offerValues, pod_amount_text: '500' }, [
        { ...venue, owner_user_id: 'host-1' },
      ]),
    );
    expect(mockPayout).toHaveBeenLastCalledWith(null, expect.any(String));
  });

  it("prices the offer with the signed-in host's own pricing switches", () => {
    useMeStore.setState({ data: { me: { user_id: 'host-1' } as unknown as MeData['me'] } });
    renderHook(() => useHarness(offerValues));
    const [venueId, asked, hostUserId] = mockQuote.mock.calls.at(-1) ?? [];
    expect(venueId).toBe('v1');
    expect(asked).toEqual(expect.objectContaining({ model: 'PER_GUEST', rate: 300 }));
    expect(hostUserId).toBe('host-1');
  });
});
