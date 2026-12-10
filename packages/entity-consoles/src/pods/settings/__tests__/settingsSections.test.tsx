import type { ComponentType } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import AutoPodSettings from '../AutoPodSettings';
import PodReminderSettings from '../PodReminderSettings';
import RequestChangeSettings from '../RequestChangeSettings';
import VenueOfferCounterSettings from '../VenueOfferCounterSettings';
import PodCreationSettings from '../PodCreationSettings';
import HostEngagementSettings from '../HostEngagementSettings';
import type { PodSettingsSectionProps } from '../queries';

/**
 * Each section is a column of number cards, each saving exactly ONE setting. The
 * contract worth pinning is the wiring: card N shows setting N and saves ONLY
 * that setting — a swapped key would silently rewrite a different platform knob.
 */
interface Section {
  name: string;
  Component: ComponentType<PodSettingsSectionProps>;
  keys: string[];
}

const SECTIONS: Section[] = [
  {
    name: 'AutoPodSettings',
    Component: AutoPodSettings,
    keys: [
      'auto_pod_slot_window_days',
      'auto_pod_venue_expiry_hours',
      'auto_pod_assignment_expiry_hours',
      'auto_pod_cancel_health_penalty',
    ],
  },
  {
    name: 'PodReminderSettings',
    Component: PodReminderSettings,
    keys: [
      'pod_reminder_lead_hours',
      'pod_sameday_reminder_hours',
      'checkout_nudge_minutes',
      'venue_slot_reminder_lead_hours',
      'pod_feedback_delay_hours',
    ],
  },
  {
    name: 'RequestChangeSettings',
    Component: RequestChangeSettings,
    keys: [
      'venue_change_request_health_penalty',
      'host_change_request_health_penalty',
      'club_admin_change_request_health_penalty',
    ],
  },
  {
    name: 'VenueOfferCounterSettings',
    Component: VenueOfferCounterSettings,
    keys: ['venue_offer_max_counters', 'pod_booking_cutoff_hours'],
  },
  {
    name: 'PodCreationSettings',
    Component: PodCreationSettings,
    keys: ['pod_min_advance_days'],
  },
  {
    name: 'HostEngagementSettings',
    Component: HostEngagementSettings,
    keys: [
      'host_inactivity_days',
      'host_monthly_pod_target',
      'host_performance_notify_day',
      'host_underperform_threshold_pct',
    ],
  },
];

// Every card gets a distinct saved value (index + 5) so a card wired to the
// wrong setting would show the wrong number.
const settingsFor = (keys: string[]) =>
  Object.fromEntries(keys.map((key, index) => [key, index + 5])) as unknown as NonNullable<
    PodSettingsSectionProps['settings']
  >;

describe.each(SECTIONS)('$name', ({ Component, keys }) => {
  it('shows each card its own saved setting, in order', () => {
    render(<Component settings={settingsFor(keys)} loading={false} onSave={vi.fn()} />);
    const inputs = screen.getAllByRole('spinbutton');
    expect(inputs.map((input) => (input as HTMLInputElement).value)).toEqual(
      keys.map((_, index) => String(index + 5)),
    );
  });

  it('saves only the setting of the card whose Save was pressed', async () => {
    const onSave = vi.fn(async () => undefined);
    render(<Component settings={settingsFor(keys)} loading={false} onSave={onSave} />);

    const inputs = screen.getAllByRole('spinbutton');
    for (let index = 0; index < keys.length; index += 1) {
      const card = inputs[index].closest('.MuiCard-root') as HTMLElement;
      fireEvent.change(inputs[index], { target: { value: String(index + 8) } });
      fireEvent.click(within(card).getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(onSave).toHaveBeenCalledTimes(index + 1));
      expect(onSave).toHaveBeenLastCalledWith({ [keys[index]]: index + 8 });
    }
  });

  it('shows empty, unsaveable cards while the settings are still loading', () => {
    render(<Component settings={undefined} loading onSave={vi.fn()} />);
    for (const button of screen.getAllByRole('button', { name: 'Save' })) {
      expect(button).toBeDisabled();
    }
    for (const input of screen.getAllByRole('spinbutton')) {
      expect(input).toHaveValue(null);
    }
  });
});

// The total is split equally between the host and the venue, and the server keeps
// it even and within 2–20 — so the box refuses anything else instead of saving a
// number that would never apply.
describe('VenueOfferCounterSettings / its own bounds', () => {
  const INVALID = 'Enter an even number from 2 to 20 — it is split equally between the host and the venue.';
  // The group holds two cards, each with its own Save: press the one beside the box.
  const saveOf = (box: HTMLElement) => within(box.closest('.MuiCard-root') as HTMLElement).getByRole('button', { name: 'Save' });
  const renderCounters = (onSave = vi.fn(async () => undefined)) => {
    render(<VenueOfferCounterSettings settings={{ venue_offer_max_counters: 6 }} loading={false} onSave={onSave} />);
    return { onSave, box: screen.getByRole('spinbutton', { name: 'Counters per booking (host + venue)' }) };
  };

  it('heads the group and states the range on the box', () => {
    const { box } = renderCounters();
    expect(screen.getByRole('heading', { name: 'Venue booking offers' })).toBeInTheDocument();
    expect(screen.getByText('Counter offers per booking')).toBeInTheDocument();
    expect(screen.getByText('An even number from 2 to 20. Default 6 (3 each).')).toBeInTheDocument();
    expect(box).toHaveValue(6);
    expect(box).toHaveAttribute('min', '2');
    expect(box).toHaveAttribute('max', '20');
    expect(box).toHaveAttribute('step', '2');
  });

  it.each(['5', '0', '22', '1'])('refuses %s and saves nothing', (value) => {
    const { box, onSave } = renderCounters();
    fireEvent.change(box, { target: { value } });
    expect(saveOf(box)).toBeDisabled();
    expect(screen.getByText(INVALID)).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('saves the lowest and the highest total it allows', async () => {
    const { box, onSave } = renderCounters();
    fireEvent.change(box, { target: { value: '2' } });
    expect(screen.queryByText(INVALID)).not.toBeInTheDocument();
    fireEvent.click(saveOf(box));
    await waitFor(() => expect(onSave).toHaveBeenLastCalledWith({ venue_offer_max_counters: 2 }));

    fireEvent.change(box, { target: { value: '20' } });
    await waitFor(() => expect(saveOf(box)).toBeEnabled());
    fireEvent.click(saveOf(box));
    await waitFor(() => expect(onSave).toHaveBeenLastCalledWith({ venue_offer_max_counters: 20 }));
  });
});

describe('VenueOfferCounterSettings / booking cutoff', () => {
  const INVALID = 'Enter a whole number of hours from 1 to 168.';
  const renderCutoff = (onSave = vi.fn(async () => undefined), hours: number | null = 24) => {
    render(<VenueOfferCounterSettings settings={{ venue_offer_max_counters: 6, pod_booking_cutoff_hours: hours }} loading={false} onSave={onSave} />);
    return { onSave, card: screen.getByTestId('pod-settings-booking-cutoff-hours'), box: screen.getByTestId('pod-settings-booking-cutoff-hours-input') };
  };

  it('says what the cutoff does and states the range on the box', () => {
    const { card, box } = renderCutoff();
    expect(within(card).getByText('Booking cutoff')).toBeInTheDocument();
    expect(within(card).getByText(/every guest gets a full refund/)).toBeInTheDocument();
    expect(within(card).getByText('From 1 to 168 hours (a week). Default 24.')).toBeInTheDocument();
    expect(box).toHaveValue(24);
    expect(box).toHaveAttribute('min', '1');
    expect(box).toHaveAttribute('max', '168');
  });

  it.each(['0', '169', '2.5'])('refuses %s and saves nothing', (value) => {
    const { card, box, onSave } = renderCutoff();
    fireEvent.change(box, { target: { value } });
    expect(screen.getByTestId('pod-settings-booking-cutoff-hours-save')).toBeDisabled();
    expect(within(card).getByText(INVALID)).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('saves the shortest and the longest cutoff it allows, and only that setting', async () => {
    const { box, onSave } = renderCutoff();
    fireEvent.change(box, { target: { value: '1' } });
    fireEvent.click(screen.getByTestId('pod-settings-booking-cutoff-hours-save'));
    await waitFor(() => expect(onSave).toHaveBeenLastCalledWith({ pod_booking_cutoff_hours: 1 }));
    fireEvent.change(box, { target: { value: '168' } });
    await waitFor(() => expect(screen.getByTestId('pod-settings-booking-cutoff-hours-save')).toBeEnabled());
    fireEvent.click(screen.getByTestId('pod-settings-booking-cutoff-hours-save'));
    await waitFor(() => expect(onSave).toHaveBeenLastCalledWith({ pod_booking_cutoff_hours: 168 }));
  });

  it('shows an empty box before the settings arrive', () => {
    const { box } = renderCutoff(undefined, null);
    expect(box).not.toHaveValue();
  });
});

// The server holds Minimum Advance Days to 1–30, so the box refuses anything else
// instead of saving a number the admin would never see applied.
describe('PodCreationSettings / its own bounds', () => {
  const INVALID = 'Enter a whole number from 1 to 30.';
  const renderDays = (onSave = vi.fn(async () => undefined)) => {
    render(<PodCreationSettings settings={{ pod_min_advance_days: 2 }} loading={false} onSave={onSave} />);
    return { onSave, box: screen.getByRole('spinbutton', { name: 'Days in advance' }) };
  };

  it('heads the group and states the range on the box', () => {
    const { box } = renderDays();
    expect(screen.getByRole('heading', { name: 'Pod creation' })).toBeInTheDocument();
    expect(screen.getByText('Minimum Advance Days for Pod Creation')).toBeInTheDocument();
    expect(screen.getByText('A whole number from 1 to 30. Default 2.')).toBeInTheDocument();
    expect(box).toHaveValue(2);
    expect(box).toHaveAttribute('min', '1');
    expect(box).toHaveAttribute('max', '30');
  });

  it.each(['0', '31', '-1', '1.5', ''])('refuses %p and saves nothing', (value) => {
    const { box, onSave } = renderDays();
    fireEvent.change(box, { target: { value } });
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.getByText(INVALID)).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('saves the lowest and the highest number of days it allows', async () => {
    const { box, onSave } = renderDays();
    fireEvent.change(box, { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSave).toHaveBeenLastCalledWith({ pod_min_advance_days: 1 }));

    fireEvent.change(box, { target: { value: '30' } });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSave).toHaveBeenLastCalledWith({ pod_min_advance_days: 30 }));
  });
});
