/**
 * Create Pod's one-job screens: which part of a step a screen draws, the fields
 * it validates, the choices made for the host and the answers read back on
 * Review. mWeb twin: createPodScreens.test.
 */
import type { ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { Text } from 'react-native';
import { act, fireEvent, renderHook, screen, waitFor } from '@testing-library/react-native';
import { format } from 'date-fns';

import { useSmartDefaults } from '@/components/create-pod/CreatePodStepper/useSmartDefaults';
import { PodSummaryCard } from '@/components/create-pod/PodSummaryCard';
import { ReviewRows } from '@/components/create-pod/ReviewRows';
import { CreatePodScreenContext, OnScreen } from '@/components/create-pod/ScreenGate';
import { StepHeader } from '@/components/create-pod/StepHeader';
import { StepProgress } from '@/components/create-pod/StepProgress';
import { screenFieldsFor, screenForField } from '@/components/create-pod/create-pod.form';
import {
  blankCreatePodForm,
  type CreatePodClub,
  type CreatePodForm,
  type CreatePodFormValues,
  type CreatePodLocation,
  type CreatePodVenue,
} from '@/components/create-pod/create-pod.types';
import { renderWithProviders, TestProviders } from '@/utils/test-utils';

type Values = Partial<CreatePodFormValues>;

const typedTomorrow = () => format(new Date(Date.now() + 86_400_000), 'dd MM yyyy hh:mm a');

function Harness({
  values,
  children,
}: Readonly<{ values: Values; children: (form: CreatePodForm) => ReactNode }>) {
  const form = useForm<CreatePodFormValues>({
    defaultValues: { ...blankCreatePodForm, ...values },
  });
  return <>{children(form)}</>;
}

describe('OnScreen', () => {
  const parts = (
    <>
      <OnScreen name="venue">
        <Text>the venue</Text>
      </OnScreen>
      <OnScreen name={['venue', 'time']}>
        <Text>the schedule</Text>
      </OnScreen>
    </>
  );

  it('draws a whole step outside the stepper', () => {
    renderWithProviders(parts);
    expect(screen.getByText('the venue')).toBeOnTheScreen();
    expect(screen.getByText('the schedule')).toBeOnTheScreen();
  });

  it('draws only what the screen names', () => {
    renderWithProviders(
      <CreatePodScreenContext.Provider value="time">{parts}</CreatePodScreenContext.Provider>,
    );
    expect(screen.queryByText('the venue')).toBeNull();
    expect(screen.getByText('the schedule')).toBeOnTheScreen();
  });
});

describe('the fields of a screen', () => {
  const values = {
    pod_mode: 'PHYSICAL' as const,
    venue_slot_id: '',
    venue_offer_model: '',
    venue_source: 'DUNCIT' as const,
    partner_request_id: '',
    pod_type: 'PAID',
  };

  it('names the typed boxes the app holds', () => {
    expect(screenFieldsFor('time', values)).toEqual([
      'venue_slot_id',
      'pod_date_time_text',
      'pod_end_date_time_text',
      'no_of_spots_text',
    ]);
    expect(screenFieldsFor('ticket', values)).toEqual(
      expect.arrayContaining(['min_paid_guests_text', 'pod_amount_text']),
    );
    expect(screenFieldsFor('ticket', values)).not.toContain('free_reason');
  });

  it('adds the free reason to the screen that asks it', () => {
    expect(screenFieldsFor('offer', { ...values, venue_offer_model: 'FREE' })).toContain(
      'free_reason',
    );
    expect(screenFieldsFor('ticket', { ...values, pod_type: 'FREE' })).toContain('free_accepted');
    // The host's own venue and a Pod Request send no offer, so nothing there is free.
    const stale = { ...values, venue_offer_model: 'FREE' };
    expect(screenFieldsFor('offer', { ...stale, venue_source: 'OWN' })).not.toContain(
      'free_reason',
    );
    expect(screenFieldsFor('offer', { ...stale, partner_request_id: 'req-1' })).not.toContain(
      'free_reason',
    );
  });

  it('finds the screen a field is drawn on', () => {
    expect(screenForField('pod_amount_text')).toBe('ticket');
    expect(screenForField('no_of_spots_text')).toBe('time');
    expect(screenForField('pod_title')).toBe('page');
    expect(screenForField('free_reason', true)).toBe('offer');
    expect(screenForField('free_reason')).toBe('ticket');
    expect(screenForField('__nope__')).toBe('category');
  });
});

describe('useSmartDefaults', () => {
  const locations = [
    {
      id: 'l1',
      location_name: 'Pune',
      location_zones: [{ zone_name: 'Camp' }, { zone_name: 'Baner' }],
    },
  ] as CreatePodLocation[];
  const club = (id: string) => ({ id, club_name: id, locality: 'Camp' }) as CreatePodClub;
  const venue = (id: string, capacity = 30) =>
    ({ id, venue_name: id, location_id: 'l1', capacity }) as CreatePodVenue;

  const run = (
    values: Values,
    { clubs = [club('c1')], venues = [venue('v1')], zones = locations } = {},
  ) =>
    renderHook(
      () => {
        const form = useForm<CreatePodFormValues>({
          defaultValues: { ...blankCreatePodForm, location_id: 'l1', ...values },
        });
        useSmartDefaults(form, {
          clubs,
          cityClubs: clubs,
          locations: zones,
          venues,
          clubVenueIds: new Set(venues.map((entry) => entry.id)),
        });
        return form;
      },
      { wrapper: TestProviders },
    ).result;

  it('picks the only area, club, venue and space, marking nothing edited', async () => {
    const form = run({});
    await waitFor(() => expect(form.current.getValues('no_of_spots_text')).toBe('30'));
    expect(form.current.getValues()).toMatchObject({
      locality: 'Camp',
      club_id: 'c1',
      venue_id: 'v1',
      venue_space_label: 'Whole venue',
    });
    expect(form.current.getFieldState('venue_id').isDirty).toBe(false);
  });

  it('keeps the spots a copied pod already has', async () => {
    const form = run({ venue_id: 'v1', no_of_spots_text: '12' });
    await waitFor(() => expect(form.current.getValues('venue_space_label')).toBe('Whole venue'));
    expect(form.current.getValues('no_of_spots_text')).toBe('12');
  });

  it('leaves a real choice to the host', async () => {
    const form = run(
      {},
      { clubs: [club('c1'), club('c2')], venues: [venue('v1'), venue('v2')], zones: [] },
    );
    await act(async () => {});
    expect(form.current.getValues()).toMatchObject({ locality: '', club_id: '', venue_id: '' });
  });

  it('picks the only club of a virtual pod but no venue', async () => {
    const form = run({ pod_mode: 'VIRTUAL' });
    await waitFor(() => expect(form.current.getValues('club_id')).toBe('c1'));
    expect(form.current.getValues('venue_id')).toBe('');
  });

  it('picks no Duncit venue for a pod at an external venue', async () => {
    const form = run({ venue_source: 'OWN' });
    await waitFor(() => expect(form.current.getValues('club_id')).toBe('c1'));
    expect(form.current.getValues('venue_id')).toBe('');
  });
});

describe('ReviewRows', () => {
  const clubs = [{ id: 'c1', club_name: 'Runners' }] as CreatePodClub[];
  const venues = [{ id: 'v1', venue_name: 'Hall' }] as CreatePodVenue[];
  const booked: Values = {
    club_id: 'c1',
    venue_id: 'v1',
    venue_space_label: 'Terrace',
    venue_offer_model: 'FLAT',
    venue_offer_rate: '400',
    pod_amount_text: '500',
    pod_title: ' Sunday hike ',
  };
  const review = (values: Values, onEdit = jest.fn()) => {
    renderWithProviders(
      <Harness values={values}>
        {(form) => (
          <ReviewRows
            form={form}
            clubs={clubs}
            venues={venues}
            currencySymbol="₹"
            onEdit={onEdit}
          />
        )}
      </Harness>,
    );
    return screen.getByTestId('create-pod-review-rows');
  };

  it('reads back each answer with its own way back', () => {
    const onEdit = jest.fn();
    const rows = review(booked, onEdit);
    expect(rows).toHaveTextContent(/Runners/);
    expect(rows).toHaveTextContent(/Hall · Terrace/);
    expect(rows).toHaveTextContent(/₹400/);
    expect(rows).toHaveTextContent(/₹500/);
    expect(rows).toHaveTextContent(/Sunday hike/);
    fireEvent.press(screen.getByTestId('create-pod-review-edit-offer'));
    expect(onEdit).toHaveBeenCalledWith('offer');
  });

  it('names no amount for a free venue and a free ticket', () => {
    const rows = review({ ...booked, venue_offer_model: 'FREE', pod_type: 'FREE' });
    expect(rows).not.toHaveTextContent(/₹/);
    expect(screen.getByTestId('create-pod-review-edit-offer')).toBeOnTheScreen();
  });

  it('names an external venue and draws no offer line', () => {
    const rows = review({ ...booked, venue_source: 'OWN', own_venue_name: ' Rooftop ' });
    expect(rows).toHaveTextContent(/Rooftop/);
    expect(rows).not.toHaveTextContent(/Hall/);
    expect(screen.queryByTestId('create-pod-review-edit-offer')).toBeNull();
  });

  it('names a virtual pod’s meeting and skips blank answers', () => {
    const rows = review({ pod_mode: 'VIRTUAL', meeting_platform: 'GOOGLE_MEET' });
    expect(rows).toHaveTextContent(/Google Meet/);
    expect(screen.queryByTestId('create-pod-review-edit-place')).toBeNull();
    expect(screen.queryByTestId('create-pod-review-edit-page')).toBeNull();
  });
});

describe('PodSummaryCard', () => {
  const summary = (values: Values) => {
    renderWithProviders(
      <Harness values={{ pod_date_time_text: typedTomorrow(), ...values }}>
        {(form) => <PodSummaryCard form={form} venues={[]} currencySymbol="₹" onEdit={jest.fn()} />}
      </Harness>,
    );
    return screen.getByTestId('create-pod-summary');
  };

  it('shows the ticket price with its paise', () => {
    expect(summary({ pod_type: 'PAID', pod_amount_text: '799' })).toHaveTextContent(/₹799\.00/);
  });

  it('names the external venue', () => {
    expect(summary({ venue_source: 'OWN', own_venue_name: 'Rooftop' })).toHaveTextContent(
      /Rooftop/,
    );
  });

  it('drops a leftover external venue once the pod is virtual', () => {
    const card = summary({
      pod_mode: 'VIRTUAL',
      venue_source: 'OWN',
      own_venue_name: 'Rooftop',
      meeting_platform: 'GOOGLE_MEET',
    });
    expect(card).not.toHaveTextContent(/Rooftop/);
    expect(card).toHaveTextContent(/GOOGLE_MEET/);
  });
});

describe('the step header on a screen', () => {
  it('keeps the four step names in the track for a virtual pod', () => {
    renderWithProviders(
      <StepHeader screen="venue" podMode="VIRTUAL" sendsOffer onJump={jest.fn()} />,
    );
    expect(screen.getByTestId('create-pod-progress-step-1')).toHaveTextContent('Where & when');
  });

  it('asks for the external venue in its own words', () => {
    renderWithProviders(
      <StepHeader screen="venue" podMode="PHYSICAL" sendsOffer ownVenue onJump={jest.fn()} />,
    );
    expect(screen.getByTestId('create-pod-step-title')).toHaveTextContent('External venue');
    expect(screen.getByTestId('create-pod-step-subtitle')).toHaveTextContent(
      'Tell us where it happens.',
    );
  });

  it('fills the current step’s bar only as far as the host is through it', () => {
    renderWithProviders(
      <StepProgress step={1} fill={0.5} names={['One', 'Two']} onJump={jest.fn()} />,
    );
    const style = screen.getByTestId('create-pod-progress-fill-1').props.style as {
      transform: [{ scaleX: number }];
    };
    expect(style.transform[0].scaleX).toBe(0.5);
  });
});
