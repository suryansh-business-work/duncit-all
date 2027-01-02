/**
 * The host's two venue decisions in Create Pod: a Duncit venue or their own
 * (with what Duncit takes at each), and finding their own on Google Maps.
 */
import '@testing-library/jest-dom/vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import type { ReactElement } from 'react';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';
import { NO_DUNCIT_VENUE } from '@duncit/utils';

import { opLink, type OpHandler } from '../../../../__tests__/op-link';
import OwnVenuePlaceSearch from '../own-venue/OwnVenuePlaceSearch';
import VenueSourceChoice from '../own-venue/VenueSourceChoice';
import { blankCreatePodForm, type CreatePodForm, type CreatePodFormValues } from '../create-pod.types';

const withLink = (handlers: Record<string, OpHandler>, ui: ReactElement) => {
  const ops = opLink(handlers);
  const view = render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} link={ops.link}>
      {ui}
    </MockedProvider>,
  );
  return { ...view, ops };
};

const pause = (ms: number) =>
  act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  });

describe('VenueSourceChoice', () => {
  let form: CreatePodForm;

  function Harness({ values }: Readonly<{ values?: Partial<CreatePodFormValues> }>) {
    form = useForm<CreatePodFormValues>({
      defaultValues: { ...blankCreatePodForm, pod_mode: 'PHYSICAL', ...values },
    }) as UseFormReturn<CreatePodFormValues>;
    return <VenueSourceChoice form={form} />;
  }

  const options = (extra: Record<string, unknown> = {}) => () => ({
    hostVenueOptions: {
      __typename: 'HostVenueOptions',
      own_venue_enabled: true,
      duncit_venue_commission_pct: 10,
      own_venue_commission_pct: 12,
      google_search_enabled: true,
      max_images: 6,
      ...extra,
    },
  });

  const card = (source: 'duncit' | 'own') =>
    within(screen.getByTestId(`create-pod-venue-source-${source}`)).getByRole('button');

  const booking = {
    venue_id: 'v1',
    venue_slot_id: 's1',
    venue_space_label: 'Hall',
    venue_booking_pets: true,
    venue_offer_model: 'FLAT',
    venue_offer_rate: '500',
    min_paid_guests: '4',
    no_of_spots: 8,
  } as unknown as Partial<CreatePodFormValues>;

  it('offers both venues with what Duncit takes at each', async () => {
    withLink({ HostVenueOptions: options() }, <Harness />);
    expect(await screen.findByTestId('create-pod-venue-source')).toBeInTheDocument();
    expect(card('duncit')).toHaveAttribute('aria-pressed', 'true');
    expect(card('duncit')).toHaveTextContent('Duncit venue');
    expect(card('duncit')).toHaveTextContent('10% commission');
    expect(card('own')).toHaveAttribute('aria-pressed', 'false');
    expect(card('own')).toHaveTextContent('External venue');
    expect(card('own')).toHaveTextContent('12% commission');
  });

  it('drops the Duncit booking and old errors once, on moving to an external venue', async () => {
    withLink({ HostVenueOptions: options() }, <Harness values={booking} />);
    await screen.findByTestId('create-pod-venue-source');
    act(() => form.setError('venue_id', { message: 'Pick a venue' }));

    fireEvent.click(card('own'));
    expect(form.getValues('venue_source')).toBe('OWN');
    expect(form.getValues()).toMatchObject(NO_DUNCIT_VENUE);
    expect(form.getFieldState('venue_id').error).toBeUndefined();
    expect(card('own')).toHaveAttribute('aria-pressed', 'true');

    // Pressing the venue already chosen changes nothing.
    act(() => {
      form.setValue('no_of_spots', 20);
      form.setError('own_venue_name', { message: 'Enter the venue name' });
    });
    fireEvent.click(card('own'));
    expect(form.getValues('no_of_spots')).toBe(20);
    expect(form.getFieldState('own_venue_name').error?.message).toBe('Enter the venue name');

    // Going back keeps the guests: only an external venue has no booking.
    fireEvent.click(card('duncit'));
    expect(form.getValues('venue_source')).toBe('DUNCIT');
    expect(form.getValues('no_of_spots')).toBe(20);
    expect(form.getFieldState('own_venue_name').error).toBeUndefined();
  });

  it('draws nothing while no external venue rate is offered', async () => {
    const { container, ops } = withLink(
      { HostVenueOptions: options({ own_venue_enabled: false, own_venue_commission_pct: null }) },
      <Harness />,
    );
    await waitFor(() => expect(ops.callsTo('HostVenueOptions')).toHaveLength(1));
    await pause(10);
    expect(container).toBeEmptyDOMElement();
  });

  it('keeps the way back for a pod already at an external venue, quoting no missing rate', async () => {
    withLink(
      { HostVenueOptions: options({ own_venue_enabled: false, own_venue_commission_pct: null }) },
      <Harness values={{ venue_source: 'OWN' }} />,
    );
    expect(await screen.findByText('10% commission')).toBeInTheDocument();
    expect(card('own')).not.toHaveTextContent('commission');
    fireEvent.click(card('duncit'));
    expect(form.getValues('venue_source')).toBe('DUNCIT');
  });
});

describe('OwnVenuePlaceSearch', () => {
  const suggestion = {
    __typename: 'HostVenuePlaceSuggestion',
    place_id: 'gp1',
    primary_text: 'Chai Point',
    secondary_text: 'Gomti Nagar, Lucknow',
  };
  const unavailable = 'Google search is not available right now. Type the details below.';
  const box = () => screen.getByRole('combobox', { name: 'Search on Google Maps' });
  const type = (value: string) => {
    act(() => box().focus());
    fireEvent.change(box(), { target: { value } });
  };

  it('searches once three characters are typed, and hands over the picked place', async () => {
    const onPick = vi.fn();
    const { ops } = withLink(
      { HostVenuePlaceSearch: () => ({ hostVenuePlaceSearch: [suggestion] }) },
      <OwnVenuePlaceSearch locationId="loc1" sessionToken="tok" onPick={onPick} />,
    );
    expect(screen.getByText('Google Maps')).toBeInTheDocument();

    type('Ch');
    await pause(450);
    expect(ops.calls).toHaveLength(0);

    type('Chai ');
    const option = await screen.findByRole('option', { name: /Chai Point/ });
    expect(option).toHaveTextContent('Gomti Nagar, Lucknow');
    expect(ops.callsTo('HostVenuePlaceSearch')[0].variables).toEqual({
      query: 'Chai',
      session_token: 'tok',
      location_id: 'loc1',
    });

    fireEvent.click(option);
    expect(onPick).toHaveBeenLastCalledWith('gp1', 'Chai');
    fireEvent.click(screen.getByTitle('Clear'));
    expect(onPick).toHaveBeenLastCalledWith('', '');
  });

  it('says no place was found, searching without a city when none is chosen', async () => {
    const { ops } = withLink(
      { HostVenuePlaceSearch: () => ({ hostVenuePlaceSearch: [] }) },
      <OwnVenuePlaceSearch locationId="" sessionToken="tok" onPick={vi.fn()} />,
    );
    type('Nowhere');
    await waitFor(() => expect(ops.callsTo('HostVenuePlaceSearch')).toHaveLength(1));
    expect(ops.callsTo('HostVenuePlaceSearch')[0].variables).toMatchObject({ location_id: null });
    expect(await screen.findByText('No places found. Type the details below.')).toBeInTheDocument();
    // MUI announces its own empty list; what must be missing is the outage line.
    expect(screen.queryByText(unavailable)).not.toBeInTheDocument();
  });

  it('asks the host to type the details when Google cannot be searched', async () => {
    withLink(
      {
        HostVenuePlaceSearch: () => {
          throw new Error('Google is down');
        },
      },
      <OwnVenuePlaceSearch locationId="loc1" sessionToken="tok" onPick={vi.fn()} />,
    );
    type('Chai');
    expect(await screen.findByText(unavailable)).toHaveAttribute('role', 'status');
  });
});
