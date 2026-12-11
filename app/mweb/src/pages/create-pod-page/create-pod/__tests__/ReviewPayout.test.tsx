/**
 * Details' "Your payout" (ReviewPayout): the Sure payout and Max payout cards
 * Money showed, again before publishing — only for a paid pod's priced offer
 * to a venue that is not the host's own, and only once the server answered.
 */
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { blankCreatePodForm, type CreatePodFormValues, type CreatePodVenue } from '../create-pod.types';
import ReviewPayout from '../ReviewPayout';

const h = vi.hoisted(() => ({
  me: { user_id: 'host-1' } as { user_id: string } | undefined,
  payout: null as null | { side: string; min: { paid_guests: number; amount: number }; max: { paid_guests: number; amount: number } },
}));
vi.mock('../../../../user-info/useUserInfo', () => ({ useUserInfo: () => ({ me: h.me }) }));
vi.mock('../useOfferPayout', () => ({
  useOfferPayout: () => ({ payout: h.payout, refused: false, message: null, loading: false, error: null }),
}));

const PAYOUT = { side: 'HOST', min: { paid_guests: 8, amount: 916 }, max: { paid_guests: 19, amount: 2136 } };
const VENUES: CreatePodVenue[] = [
  { id: 'venue-1', venue_name: 'Indiranagar Courts', location_id: 'loc-1', owner_user_id: 'owner-9' },
  { id: 'venue-own', venue_name: 'My Studio', location_id: 'loc-1', owner_user_id: 'host-1' },
];
const PAID_OFFER: Partial<CreatePodFormValues> = {
  pod_mode: 'PHYSICAL',
  venue_id: 'venue-1',
  pod_type: 'PAID',
  pod_amount: 500,
  no_of_spots: 20,
  venue_offer_model: 'PER_GUEST',
  venue_offer_rate: '300',
  min_paid_guests: '8',
};

function Harness({ values }: Readonly<{ values: Partial<CreatePodFormValues> }>) {
  const form = useForm<CreatePodFormValues>({ defaultValues: { ...blankCreatePodForm, ...values } });
  return <ReviewPayout form={form} venues={VENUES} />;
}

beforeEach(() => {
  h.me = { user_id: 'host-1' };
  h.payout = PAYOUT;
});

describe('ReviewPayout', () => {
  it('shows the Sure payout and Max payout cards with the go-ahead line for a paid offer to another venue', () => {
    render(<Harness values={PAID_OFFER} />);
    expect(screen.getByTestId('offer-payout-min')).toHaveTextContent('Sure payout₹916at 8 paid guests');
    expect(screen.getByTestId('offer-payout-max')).toHaveTextContent('Max payout₹2,136when all 19 seats sell');
    expect(screen.getByTestId('offer-payout-confirms')).toHaveTextContent('Pod goes ahead at 8 paid guests.');
  });

  it('leaves the go-ahead line out while no minimum is typed', () => {
    render(<Harness values={{ ...PAID_OFFER, min_paid_guests: '' }} />);
    expect(screen.getByTestId('offer-payout-min')).toBeInTheDocument();
    expect(screen.queryByTestId('offer-payout-confirms')).not.toBeInTheDocument();
  });

  it("shows nothing at the host's own venue, which has no one to agree a minimum with", () => {
    render(<Harness values={{ ...PAID_OFFER, venue_id: 'venue-own' }} />);
    expect(screen.queryByTestId('offer-payout')).not.toBeInTheDocument();
  });

  it('shows nothing for a free pod, which earns the host no payout', () => {
    render(<Harness values={{ ...PAID_OFFER, pod_type: 'FREE' }} />);
    expect(screen.queryByTestId('offer-payout')).not.toBeInTheDocument();
  });

  it('shows nothing until the server has answered', () => {
    h.payout = null;
    render(<Harness values={PAID_OFFER} />);
    expect(screen.queryByTestId('offer-payout')).not.toBeInTheDocument();
  });

  it('shows nothing for a pod that sends its venue no offer (a confirmed Pod Request)', () => {
    render(<Harness values={{ ...PAID_OFFER, partner_request_id: 'req-1' }} />);
    expect(screen.queryByTestId('offer-payout')).not.toBeInTheDocument();
  });

  it("shows the payout for a venue the list no longer has, as it is not the host's own", () => {
    render(<Harness values={{ ...PAID_OFFER, venue_id: 'venue-gone' }} />);
    expect(screen.getByTestId('offer-payout-min')).toBeInTheDocument();
  });

  it('still shows the payout when the signed-in host is not known yet, as the venue is not theirs', () => {
    h.me = undefined;
    render(<Harness values={{ ...PAID_OFFER, venue_id: 'venue-own' }} />);
    expect(screen.getByTestId('offer-payout-min')).toBeInTheDocument();
  });
});
