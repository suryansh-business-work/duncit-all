import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { HostOfferActions } from '@/components/venue-offer/HostOfferActions';
import type { HostOfferAnswers, PodVenueOffer } from '@/hooks/usePodVenueOffer';
import { renderWithProviders } from '@/utils/test-utils';
import { counteredOffer, hostAnswersApi, offerTerms } from '@/utils/venue-offer-fixture';

const mockQuote = jest.fn((..._args: unknown[]) => ({
  result: null,
  error: null,
  isLoading: false,
}));
jest.mock('@/hooks/useCounterQuote', () => ({
  useCounterQuote: (...args: unknown[]) => mockQuote(...args),
}));
type AcceptQuoteState = {
  result: { ok: boolean; message: string | null; payout: unknown } | null;
  error: string | null;
  isLoading: boolean;
};
const PAYOUT = {
  side: 'HOST',
  min: { paid_guests: 8, amount: 916 },
  max: { paid_guests: 19, amount: 2136 },
};
const mockAcceptQuote = jest.fn((..._args: unknown[]): AcceptQuoteState => ({
  result: { ok: true, message: null, payout: PAYOUT },
  error: null,
  isLoading: false,
}));
jest.mock('@/hooks/useHostAcceptQuote', () => ({
  useHostAcceptQuote: (...args: unknown[]) => mockAcceptQuote(...args),
}));

const element = (offer: PodVenueOffer, answers: HostOfferAnswers) => (
  <HostOfferActions
    podId="pod-1"
    offer={offer}
    podTitle="Sunday Badminton"
    venueName="Court House"
    answers={answers}
  />
);

const mount = (offer: PodVenueOffer, answers: HostOfferAnswers = hostAnswersApi()) => {
  const view = renderWithProviders(element(offer, answers));
  return Object.assign(answers, {
    rerenderWith: (next: PodVenueOffer) => view.rerender(element(next, answers)),
  });
};

beforeEach(() => {
  mockQuote.mockReset();
  mockQuote.mockReturnValue({ result: null, error: null, isLoading: false });
  mockAcceptQuote.mockReset();
  mockAcceptQuote.mockReturnValue({
    result: { ok: true, message: null, payout: PAYOUT },
    error: null,
    isLoading: false,
  });
});

const confirm = async () => {
  await act(async () => {
    fireEvent.press(screen.getByTestId('offer-answer-confirm'));
  });
};

describe('HostOfferActions', () => {
  it("offers nothing while the host's own offer waits on the venue", () => {
    mount(offerTerms());
    expect(screen.queryByTestId('host-offer-accept')).toBeNull();
    expect(screen.queryByTestId('host-offer-counter')).toBeNull();
  });

  it("accepts the venue's counter for the round read, naming what the venue receives", async () => {
    const answers = mount(counteredOffer());
    fireEvent.press(screen.getByTestId('host-offer-accept'));
    expect(screen.getByText("Accept the venue's terms?")).toBeOnTheScreen();
    expect(screen.getByText(/The venue receives ₹3,500 – ₹7,000\.$/)).toBeOnTheScreen();
    // The pod's own terms to start from, and the host's own payout on them.
    expect(screen.getByTestId('field-ticket_price')).toHaveProp('value', '500');
    expect(screen.getByTestId('field-min_paid_guests')).toHaveProp('value', '');
    expect(mockAcceptQuote).toHaveBeenLastCalledWith(
      'pod-1',
      null,
      true,
      "We couldn't price these terms.",
    );
    expect(screen.getByTestId('host-accept-payout-range')).toHaveProp(
      'aria-label',
      '₹916 min / ₹2,136 max',
    );
    await confirm();
    expect(answers.accept).toHaveBeenCalledWith(2, null);
    await waitFor(() => expect(screen.queryByTestId('host-accept-sheet')).toBeNull());
  });

  it('accepts with a new ticket price and minimum paid guests, priced live, for the round read when it opened', async () => {
    const answers = mount(counteredOffer({ min_paid_guests: 6 }));
    fireEvent.press(screen.getByTestId('host-offer-accept'));
    expect(screen.getByTestId('field-min_paid_guests')).toHaveProp('value', '6');
    expect(screen.getByText('Capacity: 19 paid guests + you')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('field-ticket_price'), '600');
    fireEvent.changeText(screen.getByTestId('field-min_paid_guests'), '8');
    expect(
      screen.getByText('Pod goes ahead at 8 paid guests. Your seat does not count.'),
    ).toBeOnTheScreen();
    expect(mockAcceptQuote).toHaveBeenLastCalledWith(
      'pod-1',
      { ticket_price: 600, min_paid_guests: 8 },
      true,
      "We couldn't price these terms.",
    );
    // The venue moved meanwhile: the accept still goes for the round the host read.
    answers.rerenderWith(counteredOffer({ min_paid_guests: 6, round: 3 }));
    await confirm();
    expect(answers.accept).toHaveBeenCalledWith(2, { ticket_price: 600, min_paid_guests: 8 });
  });

  it("keeps the accept sheet open with the server's reason when the accept is refused", async () => {
    const answers = mount(counteredOffer(), hostAnswersApi({ error: 'Offer expired' }, false));
    fireEvent.press(screen.getByTestId('host-offer-accept'));
    expect(screen.getByTestId('offer-answer-error')).toHaveTextContent('Offer expired');
    await confirm();
    expect(answers.accept).toHaveBeenCalledWith(2, null);
    expect(screen.getByTestId('host-accept-sheet')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('offer-answer-cancel'));
    expect(answers.clearError).toHaveBeenCalled();
  });

  it('asks nothing for unusable pod terms and refuses them on confirm', async () => {
    const answers = mount(counteredOffer());
    fireEvent.press(screen.getByTestId('host-offer-accept'));
    fireEvent.changeText(screen.getByTestId('field-ticket_price'), '2500');
    fireEvent.changeText(screen.getByTestId('field-min_paid_guests'), '20');
    expect(mockAcceptQuote).toHaveBeenLastCalledWith(
      'pod-1',
      null,
      false,
      "We couldn't price these terms.",
    );
    expect(screen.queryByTestId('field-min_paid_guests-rule')).toBeNull();
    await confirm();
    expect(await screen.findByText('Enter a whole amount from 1 to 1999')).toBeOnTheScreen();
    expect(screen.getByText('Enter a whole number from 1 to 19')).toBeOnTheScreen();
    expect(answers.accept).not.toHaveBeenCalled();
  });

  it("shows the server's refusal before confirming and holds the accept until the terms work", async () => {
    mockAcceptQuote.mockReturnValue({
      result: { ok: false, message: 'You would earn nothing at 8 paid guests.', payout: PAYOUT },
      error: null,
      isLoading: false,
    });
    const answers = mount(counteredOffer());
    fireEvent.press(screen.getByTestId('host-offer-accept'));
    expect(screen.getByTestId('host-accept-payout-problem')).toHaveTextContent(
      'You would earn nothing at 8 paid guests.',
    );
    expect(screen.getByTestId('offer-answer-confirm')).toHaveProp('aria-disabled', true);
    await confirm();
    expect(answers.accept).not.toHaveBeenCalled();
  });

  it('holds the accept while the payout is being worked out', async () => {
    mockAcceptQuote.mockReturnValue({ result: null, error: null, isLoading: true });
    const answers = mount(counteredOffer());
    fireEvent.press(screen.getByTestId('host-offer-accept'));
    expect(screen.getByText('Working out your payout…')).toBeOnTheScreen();
    await confirm();
    expect(answers.accept).not.toHaveBeenCalled();
  });

  it('rejects with a reason for the venue', async () => {
    const answers = mount(counteredOffer());
    fireEvent.press(screen.getByTestId('host-offer-reject'));
    expect(screen.getByText('Reason for the venue (optional)')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('field-reason'), 'Too dear');
    await confirm();
    expect(answers.reject).toHaveBeenCalledWith('Too dear', 2);
  });

  it('refuses a reason longer than the venue is shown', async () => {
    const answers = mount(counteredOffer());
    fireEvent.press(screen.getByTestId('host-offer-reject'));
    fireEvent.changeText(screen.getByTestId('field-reason'), 'x'.repeat(281));
    await confirm();
    expect(await screen.findByText('Keep the note under 280 characters')).toBeOnTheScreen();
    expect(answers.reject).not.toHaveBeenCalled();
  });

  it("counters back from the venue's terms, priced for the pod, and keeps the sheet open when refused", async () => {
    const answers = mount(counteredOffer(), hostAnswersApi({ error: 'Offer expired' }, false));
    fireEvent.press(screen.getByTestId('host-offer-counter'));
    expect(screen.getByText('Counter the venue')).toBeOnTheScreen();
    expect(screen.getByText('Note to the venue (optional)')).toBeOnTheScreen();
    expect(mockQuote).toHaveBeenLastCalledWith(
      { side: 'HOST', podId: 'pod-1' },
      expect.objectContaining({ rate: 350, min_guests: 10 }),
      "We couldn't price these terms.",
      null,
    );
    // The venue moved meanwhile: the counter still goes for the round the host read.
    answers.rerenderWith(counteredOffer({ round: 3 }));
    fireEvent.changeText(screen.getByTestId('field-note'), ' Can do 320? ');
    await act(async () => {
      fireEvent.press(screen.getByTestId('venue-offer-counter-send'));
    });
    expect(answers.counter).toHaveBeenCalledWith(
      { model: 'PER_GUEST', rate: 350, min_guests: 10, offerings: ['A projector'] },
      'Can do 320?',
      2,
      null,
    );
    expect(screen.getByTestId('venue-offer-counter-error')).toHaveTextContent('Offer expired');
  });

  it("counters back with a new minimum paid guests, priced into the host's payout", async () => {
    mockQuote.mockReturnValue({
      result: { ok: true, message: null, quote: null, quote_min: null, payout: PAYOUT },
      error: null,
      isLoading: false,
    } as never);
    const answers = mount(counteredOffer());
    fireEvent.press(screen.getByTestId('host-offer-counter'));
    fireEvent.changeText(screen.getByTestId('field-min_paid_guests'), '8');
    expect(mockQuote).toHaveBeenLastCalledWith(
      { side: 'HOST', podId: 'pod-1' },
      expect.objectContaining({ rate: 350 }),
      "We couldn't price these terms.",
      { min_paid_guests: 8 },
    );
    expect(screen.getByTestId('venue-offer-counter-payout-range')).toHaveProp(
      'aria-label',
      '₹916 min / ₹2,136 max',
    );
    // An unusable ticket price prices nothing.
    fireEvent.changeText(screen.getByTestId('field-ticket_price'), '0');
    expect(mockQuote).toHaveBeenLastCalledWith(
      { side: 'HOST', podId: 'pod-1' },
      null,
      "We couldn't price these terms.",
      { ticket_price: 0, min_paid_guests: 8 },
    );
    fireEvent.changeText(screen.getByTestId('field-ticket_price'), '500');
    await act(async () => {
      fireEvent.press(screen.getByTestId('venue-offer-counter-send'));
    });
    expect(answers.counter).toHaveBeenCalledWith(
      { model: 'PER_GUEST', rate: 350, min_guests: 10, offerings: ['A projector'] },
      '',
      2,
      { min_paid_guests: 8 },
    );
  });
});

describe('HostOfferActions — the counters each side may make', () => {
  it('names how many counters the host has left beside Counter', () => {
    mount(counteredOffer({ host_counters_used: 1 }));
    expect(screen.getByTestId('host-offer-counter')).toBeOnTheScreen();
    expect(screen.getByTestId('host-offer-counters-left')).toHaveTextContent(
      '2 of 3 counters left',
    );
  });

  it('never counters back on a free pod, says why, and names no amount on accept', () => {
    // A server from before free bookings still names a share; the free flag wins.
    mount(counteredOffer({ free_pod: true }));
    expect(screen.queryByTestId('host-offer-counter')).toBeNull();
    expect(screen.getByTestId('host-offer-counters-left')).toHaveTextContent(
      'Free booking — it can only be accepted or declined, never countered.',
    );
    fireEvent.press(screen.getByTestId('host-offer-accept'));
    expect(
      screen.getByText(/^“Sunday Badminton” goes live at Court House on .+\.$/),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/The venue receives/)).toBeNull();
    // A free pod has no ticket and no paid guests to set.
    expect(screen.queryByTestId('pod-terms-fields')).toBeNull();
  });

  it('accepts a free pod without pod terms', async () => {
    const answers = mount(counteredOffer({ free_pod: true }));
    fireEvent.press(screen.getByTestId('host-offer-accept'));
    await confirm();
    expect(answers.accept).toHaveBeenCalledWith(2, null);
  });

  it('hides Counter once the host has used their share, leaving accept or reject', () => {
    mount(counteredOffer({ host_counters_used: 3 }));
    expect(screen.queryByTestId('host-offer-counter')).toBeNull();
    expect(screen.getByTestId('host-offer-accept')).toBeOnTheScreen();
    expect(screen.getByTestId('host-offer-reject')).toBeOnTheScreen();
    expect(screen.getByTestId('host-offer-counters-left')).toHaveTextContent(
      'You have used all your counters — accept or reject',
    );
  });
});
