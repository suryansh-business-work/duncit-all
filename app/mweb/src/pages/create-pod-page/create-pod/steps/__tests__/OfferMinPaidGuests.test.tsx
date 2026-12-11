/**
 * Money's minimum paid guests (VenueOfferStep → OfferMinPaidGuests): asked
 * beside a paid pod's priced offer to a venue that is not the host's own and
 * filled with the venue's own minimum while empty, with the host's private
 * payout priced by the server from the ticket price and the minimum — or the
 * server's refusal, or a failure.
 */
import '@testing-library/jest-dom/vitest';
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VenueQuote } from '@duncit/utils';

import { createPodSchema } from '../../create-pod.form';
import { blankCreatePodForm, type CreatePodFormValues, type CreatePodVenue } from '../../create-pod.types';
import { VENUE_OFFER_PAYOUT, VENUE_OFFER_QUOTE } from '../../venueOffer';
import VenueOfferStep from '../VenueOfferStep';

const h = vi.hoisted(() => ({ me: { user_id: 'host-1' } as { user_id: string } | undefined }));
vi.mock('../../../../../user-info/useUserInfo', () => ({ useUserInfo: () => ({ me: h.me }) }));

const START = new Date('2030-06-01T10:00:00.000Z');
const END = new Date('2030-06-01T12:00:00.000Z');
const QUOTE: VenueQuote = {
  model: 'PER_GUEST',
  rate: 300,
  pax: 20,
  hours: 2,
  base: 6000,
  rules: [],
  cleaning_fee: 0,
  pet_fee: 0,
  gst_pct: 0,
  taxes: 0,
  platform_fee_pct: 10,
  platform_fee: 600,
  venue_payout: 6000,
  total: 6600,
  deposit: 0,
};
const PAYOUT = { side: 'HOST', min: { paid_guests: 8, amount: 916 }, max: { paid_guests: 19, amount: 2136 } };

const VENUES: CreatePodVenue[] = [
  { id: 'venue-1', venue_name: 'Indiranagar Courts', location_id: 'loc-1', owner_user_id: 'owner-9' },
  { id: 'venue-own', venue_name: 'My Studio', location_id: 'loc-1', owner_user_id: 'host-1' },
];

const OFFER_VALUES: Partial<CreatePodFormValues> = {
  venue_id: 'venue-1',
  venue_space_label: 'Whole venue',
  pod_date_time: START,
  pod_end_date_time: END,
  no_of_spots: 20,
  venue_offer_model: 'PER_GUEST',
  venue_offer_rate: '300',
  pod_amount: 500,
};

const quoteMock: MockedResponse = {
  request: { query: VENUE_OFFER_QUOTE, variables: () => true },
  result: { data: { venueOfferQuote: { ok: true, message: null, quote: QUOTE, quote_min: null } } },
  maxUsageCount: Number.POSITIVE_INFINITY,
};

function payoutMock(sent: Record<string, unknown>[], answer: Record<string, unknown>): MockedResponse {
  return {
    request: {
      query: VENUE_OFFER_PAYOUT,
      variables: (variables: Record<string, unknown>) => {
        sent.push(variables);
        return true;
      },
    },
    result: { data: { venueOfferQuote: { ok: true, message: null, payout: null, ...answer } } },
    maxUsageCount: Number.POSITIVE_INFINITY,
  };
}

let formRef: ReturnType<typeof useForm<CreatePodFormValues, unknown, CreatePodFormValues>> | null = null;
function OfferStep({ values }: Readonly<{ values?: Partial<CreatePodFormValues> }>) {
  const form = useForm<CreatePodFormValues, unknown, CreatePodFormValues>({
    defaultValues: { ...blankCreatePodForm, ...OFFER_VALUES, ...values },
    resolver: zodResolver(createPodSchema),
  });
  formRef = form;
  return <VenueOfferStep form={form} venues={VENUES} />;
}

const renderStep = (mocks: MockedResponse[], values?: Partial<CreatePodFormValues>) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <ThemeProvider theme={createTheme()}>
        <OfferStep values={values} />
      </ThemeProvider>
    </MockedProvider>,
  );

/** Past the 300 ms debounce, then the answer. */
const debounce = async () => {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 350);
    });
  });
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  });
};

const minInput = () => screen.getByTestId('create-pod-min-paid-guests-input').querySelector('input') as HTMLInputElement;

beforeEach(() => {
  h.me = { user_id: 'host-1' };
  formRef = null;
});

describe('OfferMinPaidGuests', () => {
  it('asks the minimum with its bounds and what happens below it, keeping digits only', () => {
    renderStep([quoteMock, payoutMock([], {})]);

    expect(screen.getByText('Your seat does not count. From 1 to 19.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'About Minimum paid guests' })).toBeInTheDocument();
    fireEvent.change(minInput(), { target: { value: '8a' } });
    expect(minInput().value).toBe('8');
  });

  it('prices the host’s payout with the ticket and the minimum typed, privately', async () => {
    const sent: Record<string, unknown>[] = [];
    renderStep([quoteMock, payoutMock(sent, { payout: PAYOUT })]);
    fireEvent.change(minInput(), { target: { value: '8' } });
    expect(screen.getByTestId('offer-payout-loading')).toBeInTheDocument();
    await debounce();

    expect(sent.at(-1)).toMatchObject({
      venue_id: 'venue-1',
      host_user_id: 'host-1',
      pod_terms: { ticket_price: 500, min_paid_guests: 8 },
      offer: { model: 'PER_GUEST', rate: 300, pax: 20 },
    });
    expect(screen.getByTestId('offer-payout-cards')).toHaveAttribute('aria-label', '₹916 min / ₹2,136 max');
    expect(screen.getByTestId('offer-payout-confirms')).toHaveTextContent('Pod goes ahead at 8 paid guests.');
  });

  it('fills an empty minimum with the venue’s own once the server’s payout names it, and prices that', async () => {
    const sent: Record<string, unknown>[] = [];
    renderStep([quoteMock, payoutMock(sent, { payout: PAYOUT })]);
    expect(minInput().value).toBe('');
    await debounce();
    await debounce();

    expect(minInput().value).toBe('8');
    expect(sent.map((vars) => vars.pod_terms)).toEqual([{ ticket_price: 500 }, { ticket_price: 500, min_paid_guests: 8 }]);
  });

  it('never replaces a minimum the host typed with the venue’s own', async () => {
    renderStep([quoteMock, payoutMock([], { payout: PAYOUT })], { min_paid_guests: '5' });
    await debounce();

    expect(minInput().value).toBe('5');
  });

  it('asks nothing while the minimum is out of range, and says why', async () => {
    const sent: Record<string, unknown>[] = [];
    renderStep([quoteMock, payoutMock(sent, { payout: PAYOUT })]);
    fireEvent.change(minInput(), { target: { value: '25' } });
    await act(async () => {
      await formRef?.trigger('min_paid_guests');
    });
    await debounce();

    // Only the ticket-alone payout asked before the minimum was typed; never one with 25.
    expect(sent.map((vars) => vars.pod_terms)).toEqual([{ ticket_price: 500 }]);
    expect(screen.getByText('Enter a whole number from 1 to 19')).toBeInTheDocument();
    expect(screen.queryByTestId('offer-payout')).not.toBeInTheDocument();
  });

  it('shows the server’s refusal instead of a payout', async () => {
    renderStep([quoteMock, payoutMock([], { ok: false, message: 'Your payout would be ₹0 or less.' })]);
    await debounce();

    expect(screen.getByTestId('create-pod-payout-refused')).toHaveTextContent('Your payout would be ₹0 or less.');
    expect(screen.queryByTestId('offer-payout')).not.toBeInTheDocument();
  });

  it('says the terms could not be priced when the server refuses without a reason', async () => {
    renderStep([quoteMock, payoutMock([], { ok: false, message: null })]);
    await debounce();

    expect(screen.getByTestId('create-pod-payout-refused')).toHaveTextContent("We couldn't price these terms.");
  });

  it('shows nothing when the server prices no payout', async () => {
    renderStep([quoteMock, payoutMock([], { payout: null })]);
    await debounce();

    expect(screen.queryByTestId('offer-payout')).not.toBeInTheDocument();
    expect(screen.queryByTestId('offer-payout-loading')).not.toBeInTheDocument();
    expect(screen.queryByTestId('create-pod-payout-refused')).not.toBeInTheDocument();
  });

  it('says the payout failed when the request fails', async () => {
    renderStep([quoteMock, { request: { query: VENUE_OFFER_PAYOUT, variables: () => true }, error: new Error('down') }]);
    await debounce();

    expect(screen.getByRole('alert')).toHaveTextContent("We couldn't price these terms.");
  });

  it('asks no minimum of a free pod', () => {
    renderStep([quoteMock], { pod_type: 'FREE', pod_amount: 0 });
    expect(screen.queryByTestId('create-pod-min-paid-guests')).not.toBeInTheDocument();
  });

  it('asks no minimum at the host’s own venue and drops one typed before', async () => {
    renderStep([quoteMock], { venue_id: 'venue-own', min_paid_guests: '8' });
    await debounce();

    expect(screen.queryByTestId('create-pod-min-paid-guests')).not.toBeInTheDocument();
    expect(formRef?.getValues('min_paid_guests')).toBe('');
  });

  it('keeps a minimum while the account is unknown, and asks no field of a one-spot pod', () => {
    h.me = undefined;
    renderStep([quoteMock], { no_of_spots: 1, min_paid_guests: '' });

    expect(screen.getByTestId('create-pod-min-paid-guests')).toBeInTheDocument();
    expect(screen.queryByTestId('create-pod-min-paid-guests-input')).not.toBeInTheDocument();
  });
});
