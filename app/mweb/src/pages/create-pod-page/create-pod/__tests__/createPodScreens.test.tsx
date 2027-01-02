/**
 * Create Pod's screens: what a step draws on each (ScreenGate), the choices made
 * for the host (useSmartDefaults), Review's rows, and what Ticket, Time and the
 * progress bar fold or fill.
 */
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';

import OnScreen, { CreatePodScreenContext } from '../ScreenGate';
import ReviewRows from '../ReviewRows';
import StepProgress from '../StepProgress';
import { useSmartDefaults } from '../CreatePodStepper/useSmartDefaults';
import PricingStep from '../steps/PricingStep';
import MoneyStep from '../steps/MoneyStep';
import BookingGuestFields from '../steps/BookingGuestFields';
import {
  blankCreatePodForm,
  type CreatePodClub,
  type CreatePodFormValues,
  type CreatePodLocation,
  type CreatePodVenue,
} from '../create-pod.types';
import { fallbackT } from '../../../../i18n/fallback';

vi.mock('../../../../hooks/usePricing', () => ({ usePricing: () => ({ currency: '₹' }) }));
vi.mock('../price-panel', async (orig) => ({
  ...(await orig<object>()),
  default: () => <div data-testid="price-panel" />,
  FreePodNote: () => <div data-testid="free-note" />,
  TicketPriceField: () => <div data-testid="ticket-price" />,
}));
vi.mock('../steps/MoneyMoreOptions', () => ({ default: () => <div data-testid="money-more" /> }));
vi.mock('../steps/VenueOfferStep', () => ({ default: () => <div data-testid="venue-offer-step" /> }));

describe('OnScreen', () => {
  const draw = (current: 'venue' | 'time' | null) =>
    render(
      <CreatePodScreenContext.Provider value={current}>
        <OnScreen name="venue">venue part</OnScreen>
        <OnScreen name={['venue', 'time']}>shared part</OnScreen>
      </CreatePodScreenContext.Provider>,
    ).container.textContent;

  it('draws only the parts named for the screen, and everything outside the stepper', () => {
    expect(draw('venue')).toBe('venue partshared part');
    expect(draw('time')).toBe('shared part');
    expect(draw(null)).toBe('venue partshared part');
  });
});

const club = (id: string, locality: string) => ({ id, locality, club_name: `Club ${id}` }) as unknown as CreatePodClub;
const venue = (id: string, spaces: { label: string; capacity: number }[]) =>
  ({ id, location_id: 'loc1', venue_name: `Venue ${id}`, capacity: 30, capacity_items: spaces }) as unknown as CreatePodVenue;
const city = (zones: string[]) =>
  ({ id: 'loc1', location_zones: zones.map((zone_name) => ({ zone_name })) }) as unknown as CreatePodLocation;

const ONE_CLUB = [club('c1', 'Gomti Nagar')];
const ONE_VENUE = [venue('v1', [{ label: 'Studio', capacity: 12 }])];

function defaults(
  values: Partial<CreatePodFormValues>,
  sources: Partial<Parameters<typeof useSmartDefaults>[1]> = {},
) {
  return renderHook(() => {
    const form = useForm<CreatePodFormValues>({
      defaultValues: { ...blankCreatePodForm, pod_mode: 'PHYSICAL', location_id: 'loc1', ...values },
    });
    useSmartDefaults(form, {
      clubs: ONE_CLUB,
      cityClubs: ONE_CLUB,
      locations: [city(['Gomti Nagar', 'Aliganj'])],
      venues: ONE_VENUE,
      clubVenueIds: new Set(['v1', 'v2']),
      ...sources,
    });
    return form;
  });
}

describe('useSmartDefaults', () => {
  it('picks the only locality with a club, its only club, venue and space', async () => {
    const { result } = defaults({});
    await waitFor(() => expect(result.current.getValues('venue_space_label')).toBe('Studio'));
    expect(result.current.getValues()).toMatchObject({ locality: 'Gomti Nagar', club_id: 'c1', venue_id: 'v1', no_of_spots: 12 });
    // Opening the form alone is not an edit, so no draft is written for it.
    expect(result.current.formState.isDirty).toBe(false);
  });

  it('leaves every choice with more than one answer to the host', async () => {
    const clubs = [club('c1', 'Gomti Nagar'), club('c2', 'Aliganj')];
    const { result } = defaults({}, { clubs, cityClubs: clubs });
    await waitFor(() => expect(result.current.getValues('club_id')).toBe(''));
    expect(result.current.getValues()).toMatchObject({ locality: '', venue_id: '', venue_space_label: '' });
  });

  it('opens the club list at once in a city with no localities, and keeps a copied pod’s spots', async () => {
    const venues = [venue('v1', [{ label: 'Studio', capacity: 12 }])];
    const { result } = defaults({ venue_id: 'v1', no_of_spots: 6, location_id: '' }, { locations: [], venues });
    await waitFor(() => expect(result.current.getValues('venue_space_label')).toBe('Studio'));
    expect(result.current.getValues()).toMatchObject({ locality: '', club_id: 'c1', no_of_spots: 6 });
  });

  it('chooses no venue for a virtual pod or for the host’s own venue', async () => {
    const virtual = defaults({ pod_mode: 'VIRTUAL' });
    await waitFor(() => expect(virtual.result.current.getValues('club_id')).toBe('c1'));
    expect(virtual.result.current.getValues('venue_id')).toBe('');

    const own = defaults({ venue_source: 'OWN' });
    await waitFor(() => expect(own.result.current.getValues('club_id')).toBe('c1'));
    expect(own.result.current.getValues('venue_id')).toBe('');
  });
});

const CLUBS = ONE_CLUB;
const VENUES = ONE_VENUE;

function Rows({ values, onEdit = vi.fn() }: Readonly<{ values: Partial<CreatePodFormValues>; onEdit?: (screen: string) => void }>) {
  const form = useForm<CreatePodFormValues>({ defaultValues: { ...blankCreatePodForm, ...values } });
  return <ReviewRows form={form} clubs={CLUBS} venues={VENUES} onEdit={onEdit} />;
}

const rowsText = () => screen.getByTestId('create-pod-review-rows').textContent ?? '';

describe('ReviewRows', () => {
  const physical: Partial<CreatePodFormValues> = {
    pod_mode: 'PHYSICAL',
    club_id: 'c1',
    venue_id: 'v1',
    venue_space_label: 'Studio',
    venue_offer_model: 'PER_GUEST',
    venue_offer_rate: '250',
    pod_type: 'PAID',
    pod_amount: 799,
    pod_title: '  Clay Morning  ',
  };

  it('lists the club, place, offer, ticket and title, each with its own way back', () => {
    const onEdit = vi.fn();
    render(<Rows values={physical} onEdit={onEdit} />);
    expect(rowsText()).toContain('Club c1');
    expect(rowsText()).toContain('Venue v1 · Studio');
    expect(rowsText()).toContain(`${fallbackT('mweb.createPod.offer.model.perGuest')} · ₹250.00`);
    expect(rowsText()).toContain('₹799.00');
    expect(rowsText()).toContain('Clay Morning');
    for (const target of ['place', 'venue', 'offer', 'ticket', 'page']) {
      fireEvent.click(screen.getByTestId(`create-pod-review-edit-${target}`));
      expect(onEdit).toHaveBeenLastCalledWith(target);
    }
  });

  it('says a free venue and a free pod without an amount', () => {
    render(<Rows values={{ ...physical, venue_offer_model: 'FREE', pod_type: 'FREE' }} />);
    expect(rowsText()).toContain(fallbackT('mweb.createPod.offer.model.free'));
    expect(rowsText()).toContain(fallbackT('mweb.createPod.summaryFree'));
    expect(rowsText()).not.toContain('₹250');
  });

  it('names a virtual pod’s meeting and draws no line for a blank answer', () => {
    render(<Rows values={{ pod_mode: 'VIRTUAL', meeting_platform: 'ZOOM', club_id: 'gone', pod_title: ' ' }} />);
    expect(rowsText()).toContain('Zoom');
    expect(screen.queryByTestId('create-pod-review-edit-place')).not.toBeInTheDocument();
    expect(screen.queryByTestId('create-pod-review-edit-offer')).not.toBeInTheDocument();
    expect(screen.queryByTestId('create-pod-review-edit-page')).not.toBeInTheDocument();
  });

  it('names the host’s own venue, which is sent no offer', () => {
    render(<Rows values={{ ...physical, venue_source: 'OWN', own_venue_name: ' My Terrace ' }} />);
    expect(rowsText()).toContain('My Terrace');
    expect(screen.queryByTestId('create-pod-review-edit-offer')).not.toBeInTheDocument();
  });
});

describe('StepProgress fill', () => {
  it('fills the current step as far as its screens are walked', () => {
    render(<StepProgress step={1} fill={0.5} onJump={vi.fn()} />);
    expect(screen.getByTestId('create-pod-progress-fill-0')).toHaveStyle({ transform: 'scaleX(1)' });
    expect(screen.getByTestId('create-pod-progress-fill-1')).toHaveStyle({ transform: 'scaleX(0.5)' });
    expect(screen.getByTestId('create-pod-progress-fill-2')).toHaveStyle({ transform: 'scaleX(0)' });
  });
});

function Ticket({ preview }: Readonly<{ preview: { notViable?: boolean; venueShortfall?: boolean } }>) {
  const form = useForm<CreatePodFormValues>({ defaultValues: { ...blankCreatePodForm, pod_type: 'PAID' } });
  return (
    <PricingStep
      form={form}
      products={[]}
      showProducts={false}
      preview={{ notViable: false, venueShortfall: false, ...preview } as never}
      venueNotice={{} as never}
      offer={<div data-testid="venue-offer" />}
    />
  );
}

describe('PricingStep folds', () => {
  const toggle = () => screen.getByTestId('create-pod-earnings-fold-toggle');

  it('keeps the earnings split folded under the price, after the venue offer', () => {
    render(<Ticket preview={{}} />);
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    const price = screen.getByTestId('ticket-price');
    const offer = screen.getByTestId('venue-offer');
    expect(price.compareDocumentPosition(offer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(toggle());
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
  });

  it('holds the split open while the price does not cover the costs', () => {
    const { unmount } = render(<Ticket preview={{ notViable: true }} />);
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    unmount();
    render(<Ticket preview={{ venueShortfall: true }} />);
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
  });
});

function Guests({ pets }: Readonly<{ pets: boolean }>) {
  const form = useForm<CreatePodFormValues>({ defaultValues: { ...blankCreatePodForm, venue_booking_pets: pets } });
  return <BookingGuestFields form={form} spots={{ min: 2, max: 10, slidable: true } as never} />;
}

describe('BookingGuestFields', () => {
  it('folds pets away unless they are already coming', () => {
    const { unmount } = render(<Guests pets={false} />);
    expect(screen.getByTestId('create-pod-booking-more-toggle')).toHaveAttribute('aria-expanded', 'false');
    unmount();
    render(<Guests pets />);
    expect(screen.getByTestId('create-pod-booking-more-toggle')).toHaveAttribute('aria-expanded', 'true');
  });
});

function Money({ sendsOffer }: Readonly<{ sendsOffer: boolean }>) {
  const form = useForm<CreatePodFormValues>({ defaultValues: { ...blankCreatePodForm, pod_type: 'PAID' } });
  return (
    <MoneyStep
      form={form}
      venues={VENUES}
      sendsOffer={sendsOffer}
      products={[]}
      showProducts={false}
      preview={{ notViable: false, venueShortfall: false } as never}
      venueNotice={{} as never}
    />
  );
}

describe('MoneyStep', () => {
  it('draws the venue offer only for a pod that sends one', () => {
    const { unmount } = render(<Money sendsOffer />);
    expect(screen.getByTestId('venue-offer-step')).toBeInTheDocument();
    unmount();
    render(<Money sendsOffer={false} />);
    expect(screen.queryByTestId('venue-offer-step')).not.toBeInTheDocument();
    expect(screen.getByTestId('ticket-price')).toBeInTheDocument();
  });
});
