import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { createTheme } from '@mui/material/styles';
import { useTranslation } from '@duncit/app-settings';
import OfferChatCard from '../src/offers/chat/OfferChatCard';
import VenueAgreementCard from '../src/offers/agreement/VenueAgreementCard';
import OfferPayoutView from '../src/offers/payout/OfferPayoutView';
import PodTermsFields from '../src/offers/pod-terms/PodTermsFields';
import {
  POD_TICKET_PRICE_MAX,
  makePodTermsSchema,
  minPaidGuestsOk,
  podTermsDefaults,
  podTermsInputOf,
  podTermsSourceOf,
  type PodTermsSource,
  type PodTermsValues,
} from '../src/offers/pod-terms/pod-terms';
import { makeAgreement, makeMove, makePayout, makePodOffer, withApollo } from './offer-fixtures';

vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<object>()), notifySuccess: vi.fn(), notify: vi.fn() }));

/** The bundled English, as every form here reads it. */
const english = () => renderHook(() => useTranslation()).result.current.t;
const PAID: PodTermsSource = { ticket_price: 500, min_paid_guests: null, pax: 12 };
const errorsOf = (source: PodTermsSource | null, values: PodTermsValues) => {
  const parsed = makePodTermsSchema(english(), source).safeParse(values);
  return parsed.success ? [] : parsed.error.issues.map((issue) => issue.message);
};

describe('pod terms', () => {
  it('asks a whole ticket from 1 to the most a ticket may cost', () => {
    expect(errorsOf(PAID, { ticket_price: '1', min_paid_guests: '' })).toEqual([]);
    expect(errorsOf(PAID, { ticket_price: String(POD_TICKET_PRICE_MAX), min_paid_guests: '' })).toEqual([]);
    for (const ticket_price of ['', '0', '2000', '12.5', 'abc']) {
      expect(errorsOf(PAID, { ticket_price, min_paid_guests: '' })).toEqual(['Enter a whole amount from 1 to 1999']);
    }
  });

  it('asks a minimum from 1 to the spots less the host’s seat, and lets it stay empty while the pod has none', () => {
    expect(errorsOf(PAID, { ticket_price: '500', min_paid_guests: '11' })).toEqual([]);
    for (const min_paid_guests of ['0', '12', '2.5']) {
      expect(errorsOf(PAID, { ticket_price: '500', min_paid_guests })).toEqual(['Enter a whole number from 1 to 11']);
    }
  });

  it('an emptied minimum keeps the one the pod already has: nothing is sent for it, as on the app', () => {
    const kept = { ...PAID, min_paid_guests: 6 };
    expect(errorsOf(kept, { ticket_price: '500', min_paid_guests: '' })).toEqual([]);
    expect(podTermsInputOf(kept, { ticket_price: '500', min_paid_guests: '' })).toBeNull();
  });

  it('lets a new pod name no minimum, or one from 1 to the spots less the host’s seat', () => {
    expect(minPaidGuestsOk('', 20)).toBe(true);
    expect(minPaidGuestsOk(' 19 ', 20)).toBe(true);
    expect(minPaidGuestsOk('1', 20)).toBe(true);
    expect(minPaidGuestsOk('20', 20)).toBe(false);
    expect(minPaidGuestsOk('0', 20)).toBe(false);
    expect(minPaidGuestsOk('2.5', 20)).toBe(false);
    // A one-spot pod has no seat that pays: only "none".
    expect(minPaidGuestsOk('1', 1)).toBe(false);
  });

  it('asks nothing without a source: the venue answering, or a free pod', () => {
    expect(errorsOf(null, { ticket_price: '', min_paid_guests: 'abc' })).toEqual([]);
    expect(podTermsDefaults(null)).toEqual({ ticket_price: '', min_paid_guests: '' });
    expect(podTermsInputOf(null, { ticket_price: '600', min_paid_guests: '4' })).toBeNull();
  });

  it('starts from the pod’s own terms and sends only what changed', () => {
    const own = { ticket_price: 500, min_paid_guests: 8, pax: 12 };
    expect(podTermsDefaults(own)).toEqual({ ticket_price: '500', min_paid_guests: '8' });
    expect(podTermsInputOf(own, { ticket_price: ' 500 ', min_paid_guests: '8' })).toBeNull();
    expect(podTermsInputOf(own, { ticket_price: '650', min_paid_guests: '8' })).toEqual({ ticket_price: 650 });
    expect(podTermsInputOf(own, { ticket_price: '500', min_paid_guests: ' 5 ' })).toEqual({ min_paid_guests: 5 });
    expect(podTermsInputOf(PAID, { ticket_price: '500', min_paid_guests: '' })).toBeNull();
  });

  it('reads a paid pod’s terms off its offer, and none for a pod without a ticket', () => {
    expect(podTermsSourceOf({ ticket_price: 500, pax: 12 })).toEqual({ ticket_price: 500, min_paid_guests: null, pax: 12 });
    expect(podTermsSourceOf({ ticket_price: 500, min_paid_guests: 4, pax: 12 })).toEqual({ ticket_price: 500, min_paid_guests: 4, pax: 12 });
    expect(podTermsSourceOf({ ticket_price: null, min_paid_guests: 4, pax: 12 })).toBeNull();
    expect(podTermsSourceOf({ pax: 12 })).toBeNull();
  });
});

function TermsForm({ spots, onSubmit }: Readonly<{ spots: number; onSubmit: (values: PodTermsValues) => void }>) {
  const { t } = useTranslation();
  const source = { ticket_price: 500, min_paid_guests: null, pax: spots };
  const { control, handleSubmit } = useForm<PodTermsValues>({ resolver: zodResolver(makePodTermsSchema(t, source)), defaultValues: podTermsDefaults(source) });
  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)}>
      <PodTermsFields control={control} spots={spots} />
      <button type="submit">Save</button>
    </form>
  );
}

describe('PodTermsFields', () => {
  it('asks the ticket and the minimum, explains the minimum, and shows why a value is refused', async () => {
    const onSubmit = vi.fn();
    render(<TermsForm spots={12} onSubmit={onSubmit} />);
    expect(screen.getByLabelText('Ticket price (₹)')).toHaveValue(500);
    expect(screen.getByText('What each guest pays.')).toBeInTheDocument();
    expect(screen.getByText('Your seat does not count. From 1 to 11.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'About Minimum paid guests' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Minimum paid guests'), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Enter a whole number from 1 to 11')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Minimum paid guests'), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ ticket_price: '500', min_paid_guests: '7' }, expect.anything()));
  });

  it('asks no minimum on a pod whose only spot is the host’s', () => {
    render(<TermsForm spots={1} onSubmit={vi.fn()} />);
    expect(screen.getByLabelText('Ticket price (₹)')).toBeInTheDocument();
    expect(screen.queryByLabelText('Minimum paid guests')).not.toBeInTheDocument();
  });
});

describe('OfferPayoutView', () => {
  it('shows nothing without a payout, and a progress bar while it is worked out', () => {
    const { rerender } = render(<OfferPayoutView payout={null} />);
    expect(screen.queryByTestId('offer-payout')).not.toBeInTheDocument();
    expect(screen.queryByTestId('offer-payout-loading')).not.toBeInTheDocument();
    rerender(<OfferPayoutView loading />);
    expect(screen.getByRole('progressbar', { name: 'Working out your payout…' })).toBeInTheDocument();
  });

  it('reads the host’s private payout from the go-ahead point to every seat sold', () => {
    render(<OfferPayoutView payout={makePayout()} minPaidGuests={8} />);
    const payout = within(screen.getByRole('group', { name: 'Your payout' }));
    expect(payout.getByText('Only you can see this.')).toBeInTheDocument();
    expect(payout.getByTestId('offer-payout-cards')).toHaveAttribute('aria-label', '₹916 min / ₹2,136 max');
    expect(payout.getByTestId('offer-payout-min')).toHaveTextContent('Sure payout₹916at 8 paid guests');
    expect(payout.getByTestId('offer-payout-max')).toHaveTextContent('Max payout₹2,136when all 19 seats sell');
    expect(payout.getByTestId('offer-payout-confirms')).toHaveTextContent('Pod goes ahead at 8 paid guests. Your seat does not count.');
    expect(payout.getByTestId('offer-payout-capacity')).toHaveTextContent('Capacity: 19 paid guests + you');
  });

  it('reads one amount when both ends pay the same, without the go-ahead line for the venue', () => {
    const flat = makePayout({ side: 'VENUE', min: { paid_guests: 19, amount: 7000 }, max: { paid_guests: 19, amount: 7000 } });
    render(<OfferPayoutView payout={flat} />);
    expect(screen.getByTestId('offer-payout-min-amount')).toHaveTextContent(/^₹7,000$/);
    expect(screen.queryByTestId('offer-payout-max')).not.toBeInTheDocument();
    expect(screen.queryByTestId('offer-payout-confirms')).not.toBeInTheDocument();
  });

  it('marks a sure payout at or below ₹0 in the error colour, and one that pays in the success colour', () => {
    const theme = createTheme();
    const { rerender } = render(<OfferPayoutView payout={makePayout({ min: { paid_guests: 2, amount: -150 } })} />);
    expect(screen.getByTestId('offer-payout-min-amount')).toHaveStyle({ color: theme.palette.error.dark });
    rerender(<OfferPayoutView payout={makePayout()} />);
    expect(screen.getByTestId('offer-payout-min-amount')).toHaveStyle({ color: theme.palette.success.dark });
    // The max payout is plain text on a plain card.
    expect(screen.getByTestId('offer-payout-max-amount')).toHaveStyle({ color: theme.palette.text.primary });
  });
});

describe('VenueAgreementCard', () => {
  it('shows both sides agreed, the few numbers that matter, the go-ahead rule, the host’s payout and the contract', () => {
    withApollo([], <VenueAgreementCard agreement={makeAgreement()} />);
    const card = within(screen.getByRole('region', { name: 'Terms agreed' }));
    expect(card.getByText('Agreement DA-2026-00042')).toBeInTheDocument();
    expect(card.getByText('Host agreed')).toBeInTheDocument();
    expect(card.getByText('Venue agreed')).toBeInTheDocument();
    expect(card.getByTestId('venue-agreement-state')).toHaveTextContent('Waiting for the booking cutoff');
    expect(card.getByText('Venue cost').nextElementSibling).toHaveTextContent('₹7,000');
    expect(card.getByText('Ticket').nextElementSibling).toHaveTextContent('₹500');
    expect(card.getByText('Paid guests').nextElementSibling).toHaveTextContent('8 to 19');
    expect(card.getByText('Booking cutoff')).toBeInTheDocument();
    expect(card.getByTestId('venue-agreement-rule')).toHaveTextContent(/^Fewer than 8 paid guests by .+: the pod is cancelled and every guest gets a full refund\.$/);
    expect(card.getByTestId('offer-payout-cards')).toHaveAttribute('aria-label', '₹916 min / ₹2,136 max');
    expect(card.getByTestId('offer-payout-confirms')).toHaveTextContent('Pod goes ahead at 8 paid guests.');
    const pdf = card.getByRole('link', { name: 'View contract (PDF)' });
    expect(pdf).toHaveAttribute('href', 'https://api.duncit.com/agreements/DA-2026-00042.pdf?sig=abc');
    expect(pdf).toHaveAttribute('target', '_blank');
    expect(pdf).toHaveAttribute('rel', 'noopener noreferrer');
    expect(card.getByText('A copy was sent to your email and WhatsApp.')).toBeInTheDocument();
    expect(card.queryByTestId('venue-agreement-auto')).not.toBeInTheDocument();
  });

  it.each([
    ['CONFIRMED', 'Going ahead', 'MuiChip-colorSuccess'],
    ['CANCELLED', 'Cancelled — guests refunded', 'MuiChip-colorError'],
  ])('says the pod is %s once the cutoff is checked', (outcome, label, colour) => {
    withApollo([], <VenueAgreementCard agreement={makeAgreement({ outcome })} />);
    expect(screen.getByTestId('venue-agreement-state')).toHaveTextContent(label);
    expect(screen.getByTestId('venue-agreement-state')).toHaveClass(colour);
  });

  it('reads a venue’s auto-accepted booking without a minimum: booked, no rule, no go-ahead line, no cutoff, no PDF yet', () => {
    const venue = makeAgreement({
      side: 'VENUE',
      auto_accepted: true,
      min_paid_guests: null,
      booking_cutoff_at: null,
      confirm_at_paid_guests: 1,
      payout_min: 7000,
      payout_max: 7000,
      pdf_url: '',
    });
    withApollo([], <VenueAgreementCard agreement={venue} />);
    expect(screen.getByTestId('venue-agreement-state')).toHaveTextContent('Booked');
    expect(screen.getByTestId('venue-agreement-state')).toHaveClass('MuiChip-colorSuccess');
    expect(screen.getByTestId('venue-agreement-auto')).toHaveTextContent('Booked automatically');
    expect(screen.getByTestId('venue-agreement-rule')).toHaveTextContent('No minimum — the pod runs with any number of guests.');
    expect(screen.queryByText('Booking cutoff')).not.toBeInTheDocument();
    expect(screen.queryByTestId('offer-payout-confirms')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'View contract (PDF)' })).not.toBeInTheDocument();
  });

  it('says no minimum when the cutoff is unknown, and names the waiting state in the warning colour', () => {
    withApollo([], <VenueAgreementCard agreement={makeAgreement({ booking_cutoff_at: null })} />);
    expect(screen.getByTestId('venue-agreement-rule')).toHaveTextContent('No minimum');
    expect(screen.getByTestId('venue-agreement-state')).toHaveClass('MuiChip-colorWarning');
  });
});

describe('the agreement in the venue chat', () => {
  const subject = { pod_id: 'pod-1', pod_title: 'Pottery night', venue_name: 'Skyline Banquets' };
  const accepted = makeMove({ event: 'ACCEPTED', by: 'HOST', round: 2 });
  const agreedLive = makePodOffer({ status: 'ACCEPTED', awaiting: null, agreement: makeAgreement() });
  const renderCard = (move = accepted, newest = true, live = agreedLive) =>
    withApollo([], <OfferChatCard move={move} viewer="HOST" newest={newest} answering={{ live, subject, onAnswered: vi.fn() }} />);

  it('shows the agreed terms under the accept that closed the bargain', () => {
    renderCard();
    expect(screen.getByRole('region', { name: 'Terms agreed' })).toBeInTheDocument();
  });

  it('shows them nowhere else: an older line, another move, another booking, or before both agreed', () => {
    renderCard(accepted, false);
    renderCard(makeMove({ event: 'COUNTER', by: 'VENUE', round: 2 }));
    renderCard(makeMove({ event: 'ACCEPTED', by: 'HOST', slot_id: 'slot-2' }));
    renderCard(accepted, true, makePodOffer({ status: 'ACCEPTED', awaiting: null }));
    expect(screen.getAllByRole('article')).toHaveLength(4);
    expect(screen.queryByRole('region', { name: 'Terms agreed' })).not.toBeInTheDocument();
  });

  it('shows nothing to staff, who answer nothing', () => {
    withApollo([], <OfferChatCard move={accepted} viewer="STAFF" newest />);
    expect(screen.queryByRole('region', { name: 'Terms agreed' })).not.toBeInTheDocument();
  });
});
