import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { notifySuccess } from '@duncit/dialogs';
import HostOfferActions from '../src/offers/host/HostOfferActions';
import { ACCEPT_VENUE_COUNTER, COUNTER_AS_HOST, HOST_ACCEPT_QUOTE, HOST_COUNTER_OFFER_QUOTE, type PodOffer } from '../src/offers/host/queries';
import OfferRequestCard from '../src/offers/OfferRequestCard';
import { VENUE_COUNTER_QUOTE } from '../src/offers/queries';
import {
  SETTLED,
  counteredPodOffer,
  failWith,
  flatQuote,
  makeOffer,
  makePayout,
  makePodOffer,
  makeRequest,
  mockOf,
  withApollo,
  type Vars,
} from './offer-fixtures';

vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<object>()), notifySuccess: vi.fn(), notify: vi.fn() }));
vi.mock('@duncit/media-picker', async () => ({ MediaPickerDialog: (await import('./media-picker-stub')).MediaPickerStub }));

const subject = { pod_id: 'pod-1', pod_title: 'Pottery night', venue_name: 'Skyline Banquets' };
const dialog = () => within(screen.getByRole('dialog'));
/** The venue's flat ₹7,000 counter on a ₹500-a-ticket pod of 20 spots that goes ahead at 8 paid guests. */
const paidCounter = (over: Partial<PodOffer> = {}) => counteredPodOffer({ ticket_price: 500, min_paid_guests: 8, ...over });

const renderActions = (offer: PodOffer, mocks: Parameters<typeof withApollo>[0], podIsFree = false) => {
  const onDone = vi.fn();
  withApollo(mocks, <HostOfferActions offer={offer} subject={subject} podIsFree={podIsFree} onDone={onDone} />);
  return onDone;
};

const acceptQuote = (seen: Vars[], answer = { ok: true, message: null as string | null, payout: makePayout() }) =>
  mockOf(HOST_ACCEPT_QUOTE, () => ({ data: { hostAcceptQuote: { __typename: 'VenueOfferAcceptQuote', reason: null, ...answer } } }), seen);

beforeEach(() => {
  vi.mocked(notifySuccess).mockClear();
});

describe("the host's accept, with the pod's own terms beside it", () => {
  it('starts from the pod’s ticket and minimum, shows the host’s payout, and accepts as it is', async () => {
    const seen: Vars[] = [];
    const sent: Vars[] = [];
    const onDone = renderActions(paidCounter(), [
      acceptQuote(seen),
      mockOf(ACCEPT_VENUE_COUNTER, () => ({ data: { acceptVenueCounterOffer: paidCounter({ status: 'ACCEPTED', awaiting: null }) } }), sent),
    ]);
    fireEvent.click(screen.getByTestId('host-offer-accept'));
    expect(dialog().getByLabelText('Ticket price (₹)')).toHaveValue(500);
    expect(dialog().getByLabelText('Minimum paid guests')).toHaveValue(8);
    expect(await dialog().findByTestId('offer-payout-cards', {}, SETTLED)).toHaveAttribute('aria-label', '₹916 min / ₹2,136 max');
    expect(dialog().getByTestId('offer-payout-confirms')).toHaveTextContent('Pod goes ahead at 8 paid guests.');
    expect(seen).toEqual([{ pod_id: 'pod-1' }]);
    await waitFor(() => expect(dialog().getByTestId('answer-offer-submit')).toBeEnabled(), SETTLED);
    fireEvent.click(dialog().getByTestId('answer-offer-submit'));
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1), SETTLED);
    expect(sent).toEqual([{ pod_id: 'pod-1', round: 2 }]);
  });

  it('asks the server again for changed terms, and sends only what changed', async () => {
    const seen: Vars[] = [];
    const sent: Vars[] = [];
    renderActions(paidCounter(), [
      acceptQuote(seen),
      mockOf(ACCEPT_VENUE_COUNTER, () => ({ data: { acceptVenueCounterOffer: paidCounter({ status: 'ACCEPTED', awaiting: null }) } }), sent),
    ]);
    fireEvent.click(screen.getByTestId('host-offer-accept'));
    fireEvent.change(dialog().getByLabelText('Ticket price (₹)'), { target: { value: '650' } });
    fireEvent.change(dialog().getByLabelText('Minimum paid guests'), { target: { value: '10' } });
    await waitFor(() => expect(seen).toContainEqual({ pod_id: 'pod-1', pod_terms: { ticket_price: 650, min_paid_guests: 10 } }), SETTLED);
    expect(await dialog().findByTestId('offer-payout-confirms')).toHaveTextContent('Pod goes ahead at 10 paid guests.');
    await waitFor(() => expect(dialog().getByTestId('answer-offer-submit')).toBeEnabled(), SETTLED);
    fireEvent.click(dialog().getByTestId('answer-offer-submit'));
    await waitFor(() => expect(sent).toEqual([{ pod_id: 'pod-1', round: 2, pod_terms: { ticket_price: 650, min_paid_guests: 10 } }]), SETTLED);
    expect(notifySuccess).toHaveBeenCalledWith('Accepted — your pod is live.');
  });

  it('says why the server would refuse the accept, and does not offer it', async () => {
    const refusal = 'At 8 paid guests you would earn ₹0 or less. Raise the ticket or the minimum.';
    renderActions(paidCounter(), [acceptQuote([], { ok: false, message: refusal, payout: makePayout({ min: { paid_guests: 8, amount: -40 } }) })]);
    fireEvent.click(screen.getByTestId('host-offer-accept'));
    expect(await dialog().findByTestId('host-accept-refused', {}, SETTLED)).toHaveTextContent(refusal);
    expect(dialog().getByTestId('answer-offer-submit')).toBeDisabled();
  });

  it('falls back to its own words when a refusal comes without a message', async () => {
    renderActions(paidCounter(), [acceptQuote([], { ok: false, message: null, payout: makePayout() })]);
    fireEvent.click(screen.getByTestId('host-offer-accept'));
    expect(await dialog().findByTestId('host-accept-refused', {}, SETTLED)).toHaveTextContent("We couldn't price these terms.");
  });

  it('says the check failed but still lets the host accept — the server checks again', async () => {
    renderActions(paidCounter(), [mockOf(HOST_ACCEPT_QUOTE, failWith('Network down'))]);
    fireEvent.click(screen.getByTestId('host-offer-accept'));
    expect(await dialog().findByText("We couldn't price these terms.", {}, SETTLED)).toBeInTheDocument();
    await waitFor(() => expect(dialog().getByTestId('answer-offer-submit')).toBeEnabled(), SETTLED);
  });

  it('asks nothing for terms that are not valid, and holds the accept with the reason', async () => {
    const seen: Vars[] = [];
    const sent: Vars[] = [];
    renderActions(paidCounter(), [acceptQuote(seen), mockOf(ACCEPT_VENUE_COUNTER, () => ({ data: { acceptVenueCounterOffer: paidCounter() } }), sent)]);
    fireEvent.click(screen.getByTestId('host-offer-accept'));
    await waitFor(() => expect(seen).toHaveLength(1), SETTLED);
    fireEvent.change(dialog().getByLabelText('Minimum paid guests'), { target: { value: '20' } });
    await waitFor(() => expect(dialog().getByTestId('answer-offer-submit')).toBeEnabled(), SETTLED);
    expect(dialog().queryByTestId('offer-payout')).not.toBeInTheDocument();
    fireEvent.click(dialog().getByTestId('answer-offer-submit'));
    expect(await dialog().findByText('Enter a whole number from 1 to 19')).toBeInTheDocument();
    expect(seen).toHaveLength(1);
    expect(sent).toEqual([]);
  });

  it('says nothing about going ahead for a pod without a minimum, until the host sets one', async () => {
    const seen: Vars[] = [];
    renderActions(paidCounter({ min_paid_guests: null }), [acceptQuote(seen)]);
    fireEvent.click(screen.getByTestId('host-offer-accept'));
    expect(dialog().getByLabelText('Minimum paid guests')).toHaveValue(null);
    expect(await dialog().findByTestId('offer-payout-cards', {}, SETTLED)).toBeInTheDocument();
    expect(dialog().queryByTestId('offer-payout-confirms')).not.toBeInTheDocument();
    fireEvent.change(dialog().getByLabelText('Minimum paid guests'), { target: { value: '5' } });
    await waitFor(() => expect(seen).toContainEqual({ pod_id: 'pod-1', pod_terms: { min_paid_guests: 5 } }), SETTLED);
    expect(dialog().getByTestId('offer-payout-confirms')).toHaveTextContent('Pod goes ahead at 5 paid guests.');
  });

  it('asks nothing beside a free pod’s accept', () => {
    renderActions(paidCounter(), [], true);
    fireEvent.click(screen.getByTestId('host-offer-accept'));
    expect(dialog().queryByLabelText('Ticket price (₹)')).not.toBeInTheDocument();
    expect(dialog().getByTestId('answer-offer-submit')).toBeEnabled();
  });

  it('asks nothing beside a reject', () => {
    renderActions(paidCounter(), []);
    fireEvent.click(screen.getByTestId('host-offer-reject'));
    expect(dialog().queryByLabelText('Ticket price (₹)')).not.toBeInTheDocument();
    expect(dialog().getByLabelText('Reason for the venue (optional)')).toBeInTheDocument();
  });
});

describe("the host's counter back, with the pod's own terms beside it", () => {
  const counterQuote = (seen: Vars[]) =>
    mockOf(
      HOST_COUNTER_OFFER_QUOTE,
      (vars) => {
        const pod = vars.pod_terms as { min_paid_guests?: number } | undefined;
        const at = pod?.min_paid_guests ?? 8;
        const payout = makePayout({ min: { paid_guests: at, amount: 916 } });
        return { data: { hostCounterQuote: { __typename: 'VenueOfferQuoteResult', ok: true, message: null, quote: flatQuote, quote_min: flatQuote, payout } } };
      },
      seen,
    );

  it('prices the counter with the pod terms changed beside it, shows the host’s payout, and sends both', async () => {
    const seen: Vars[] = [];
    const sent: Vars[] = [];
    const onDone = renderActions(paidCounter({ min_paid_guests: null }), [
      counterQuote(seen),
      mockOf(COUNTER_AS_HOST, () => ({ data: { counterVenueOfferAsHost: makePodOffer({ round: 3 }) } }), sent),
    ]);
    fireEvent.click(screen.getByTestId('host-offer-counter'));
    const form = dialog();
    expect(form.getByLabelText('Ticket price (₹)')).toHaveValue(500);
    expect(form.getByLabelText('Minimum paid guests')).toHaveValue(null);
    await waitFor(() => expect(seen).toContainEqual({ pod_id: 'pod-1', terms: { model: 'FLAT', rate: 7000 } }), SETTLED);
    expect(await form.findByTestId('offer-payout-cards')).toHaveAttribute('aria-label', '₹916 min / ₹2,136 max');
    expect(form.queryByTestId('offer-payout-confirms')).not.toBeInTheDocument();

    fireEvent.change(form.getByLabelText('Minimum paid guests'), { target: { value: '6' } });
    await waitFor(() => expect(seen).toContainEqual({ pod_id: 'pod-1', terms: { model: 'FLAT', rate: 7000 }, pod_terms: { min_paid_guests: 6 } }), SETTLED);
    expect(await form.findByTestId('offer-payout-confirms')).toHaveTextContent('Pod goes ahead at 6 paid guests.');
    fireEvent.click(form.getByTestId('counter-offer-submit'));
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1), SETTLED);
    expect(sent).toEqual([
      { pod_id: 'pod-1', terms: { model: 'FLAT', rate: 7000, offerings: [] }, note: null, round: 2, pod_terms: { min_paid_guests: 6 } },
    ]);
  });

  it('asks no price while the pod terms are not valid, and holds the counter with the reason', async () => {
    const seen: Vars[] = [];
    const sent: Vars[] = [];
    renderActions(paidCounter(), [counterQuote(seen), mockOf(COUNTER_AS_HOST, () => ({ data: { counterVenueOfferAsHost: makePodOffer() } }), sent)]);
    fireEvent.click(screen.getByTestId('host-offer-counter'));
    await waitFor(() => expect(seen).toHaveLength(1), SETTLED);
    fireEvent.change(dialog().getByLabelText('Ticket price (₹)'), { target: { value: '0' } });
    fireEvent.click(dialog().getByTestId('counter-offer-submit'));
    expect(await dialog().findByText('Enter a whole amount from 1 to 1999')).toBeInTheDocument();
    expect(seen).toHaveLength(1);
    expect(sent).toEqual([]);
  });
});

describe("the venue's counter", () => {
  it('shows the venue its own payout and asks none of the pod terms', async () => {
    const venuePayout = makePayout({ side: 'VENUE', min: { paid_guests: 19, amount: 7000 }, max: { paid_guests: 19, amount: 7000 } });
    withApollo(
      [
        mockOf(VENUE_COUNTER_QUOTE, () => ({
          data: { venueCounterQuote: { __typename: 'VenueOfferQuoteResult', ok: true, message: null, quote: flatQuote, quote_min: flatQuote, payout: venuePayout } },
        })),
      ],
      <OfferRequestCard request={makeRequest({ offer: makeOffer({ ticket_price: 500 }) })} onDone={vi.fn()} />,
    );
    fireEvent.click(screen.getByTestId('offer-counter-slot-1'));
    expect(dialog().queryByLabelText('Ticket price (₹)')).not.toBeInTheDocument();
    expect(await dialog().findByTestId('offer-payout-min-amount', {}, SETTLED)).toHaveTextContent(/^₹7,000$/);
    expect(dialog().queryByTestId('offer-payout-confirms')).not.toBeInTheDocument();
  });
});
