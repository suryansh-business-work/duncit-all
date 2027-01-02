import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { formatDay } from '@duncit/app-settings';
import VenueCalendar from '../src/venue-calendar/VenueCalendar';
import { makeSlot } from './fixtures';
import { makePricing } from './pricing-fixtures';
import type { VenuePricingData } from '../src/pricing/types';
import type { VenueSlotRow } from '../src/types';

const h = vi.hoisted(() => ({
  slots: [] as unknown[],
  slotsError: undefined as Error | undefined,
  ranges: [] as { from: Date; to: Date }[],
  pricing: null as unknown,
  save: vi.fn(),
  saveHolidays: vi.fn(),
}));

vi.mock('../src/useVenueSlots', () => ({
  useVenueSlots: (_venueId: string, range: { from: Date; to: Date }) => {
    h.ranges.push(range);
    return { slots: h.slots, error: h.slotsError, pending: false };
  },
}));
vi.mock('../src/pricing/usePricingModule', () => ({
  usePricingModule: () => ({ pricing: h.pricing, save: h.save, saveHolidays: h.saveHolidays }),
}));

const booked = (ymd: string): VenueSlotRow =>
  makeSlot({ start_at: `${ymd}T10:00:00`, end_at: `${ymd}T12:00:00`, status: 'BOOKED', booked_pod_title: 'Board games night' });

const mount = (holidays: string[] = []) => {
  const onVenueChanged = vi.fn().mockResolvedValue(undefined);
  render(<VenueCalendar venueId="venue-1" holidays={holidays} onVenueChanged={onVenueChanged} />);
  return { onVenueChanged };
};

const openDay = (ymd: string) => {
  fireEvent.click(screen.getByTestId(`availability-day-${ymd}`));
  return screen.findByTestId('venue-calendar-day');
};

beforeEach(() => {
  // Only the clock the calendar reads: Testing Library keeps its real timers.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 10, 12, 0, 0));
  h.slots = [];
  h.slotsError = undefined;
  h.ranges = [];
  h.pricing = makePricing({ blocked_dates: ['2026-12-20'] }) satisfies VenuePricingData;
  h.save.mockReset().mockResolvedValue(undefined);
  h.saveHolidays.mockReset().mockResolvedValue(undefined);
});
afterEach(() => vi.useRealTimers());

describe('VenueCalendar', () => {
  it('marks the saved blocked dates on the month and nothing else', () => {
    mount();
    expect(within(screen.getByTestId('availability-day-2026-12-20')).getByText('Blocked')).toBeInTheDocument();
    expect(within(screen.getByTestId('availability-day-2026-12-21')).queryByText('Blocked')).toBeNull();
    expect(screen.getByText('Calendar')).toBeInTheDocument();
  });

  it('says how to use the month before drawing it', () => {
    mount();
    const hint = screen.getByTestId('venue-calendar-hint');
    const firstDay = screen.getByTestId('availability-day-2026-12-01');
    expect(hint.compareDocumentPosition(firstDay)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('marks no date blocked while the saved pricing has not arrived', () => {
    h.pricing = null;
    mount();
    expect(within(screen.getByTestId('availability-day-2026-12-20')).queryByText('Blocked')).toBeNull();
  });

  it('reads the next month when the owner moves on', () => {
    mount();
    const first = h.ranges[0].from.toISOString();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByTestId('availability-day-2027-01-15')).toBeInTheDocument();
    expect(h.ranges.at(-1)?.from.toISOString()).not.toBe(first);
  });

  it('shows the server message when the slots cannot be read', () => {
    h.slotsError = new Error('Slots are unavailable');
    mount();
    expect(screen.getByText('Slots are unavailable')).toBeInTheDocument();
  });

  it('opens a date in the drawer with its state, and closes it again', async () => {
    mount(['2026-12-20']);
    const drawer = await openDay('2026-12-20');
    expect(within(drawer).getByText(formatDay('2026-12-20'))).toBeInTheDocument();
    expect(within(drawer).getByTestId('pricing-day-block').querySelector('input')).toBeChecked();
    expect(within(drawer).getByTestId('pricing-day-holiday').querySelector('input')).toBeChecked();
    expect(within(drawer).queryByText(/stay booked/i)).toBeNull();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('venue-calendar-day')).toBeNull());
  });

  it('says a booking that day is kept when the date has one', async () => {
    h.slots = [booked('2026-12-15')];
    mount();
    const drawer = await openDay('2026-12-15');
    expect(within(drawer).getByTestId('pricing-day-block').querySelector('input')).not.toBeChecked();
    expect(within(drawer).getByText(/stay booked/i)).toBeInTheDocument();
  });

  it('blocks a date by writing it into the saved pricing beside the dates already blocked', async () => {
    mount();
    const drawer = await openDay('2026-12-15');
    fireEvent.click(within(drawer).getByTestId('pricing-day-block').querySelector('input') as HTMLInputElement);
    await waitFor(() => expect(h.save).toHaveBeenCalledTimes(1));
    expect(h.save.mock.calls[0][0]).toMatchObject({ blocked_dates: ['2026-12-15', '2026-12-20'], base_rate: 300 });
  });

  it('refuses to block a date while the saved pricing is missing, and says the venue could not be loaded', async () => {
    h.pricing = null;
    mount();
    const drawer = await openDay('2026-12-15');
    fireEvent.click(within(drawer).getByTestId('pricing-day-block').querySelector('input') as HTMLInputElement);
    expect(await within(drawer).findByText('Could not load this venue. Try again.')).toBeInTheDocument();
    expect(h.save).not.toHaveBeenCalled();
  });

  it('marks a holiday through the venue settings, then re-reads the venue', async () => {
    const { onVenueChanged } = mount(['2026-12-25']);
    const drawer = await openDay('2026-12-15');
    fireEvent.click(within(drawer).getByTestId('pricing-day-holiday').querySelector('input') as HTMLInputElement);
    await waitFor(() => expect(onVenueChanged).toHaveBeenCalledTimes(1));
    expect(h.saveHolidays).toHaveBeenCalledWith(['2026-12-15', '2026-12-25']);
  });

  it('shows the server message when a write fails, and lets the owner dismiss it', async () => {
    h.saveHolidays.mockRejectedValue({ errors: [{ message: 'Not your venue' }] });
    mount();
    const drawer = await openDay('2026-12-15');
    fireEvent.click(within(drawer).getByTestId('pricing-day-holiday').querySelector('input') as HTMLInputElement);
    const alert = await within(drawer).findByRole('alert');
    expect(alert).toHaveTextContent('Not your venue');
    fireEvent.click(within(alert).getByRole('button'));
    await waitFor(() => expect(within(drawer).queryByRole('alert')).toBeNull());
  });

  it('falls back to its own sentence when the server sends an empty message', async () => {
    h.saveHolidays.mockRejectedValue({ errors: [{ message: '' }] });
    mount();
    const drawer = await openDay('2026-12-15');
    fireEvent.click(within(drawer).getByTestId('pricing-day-holiday').querySelector('input') as HTMLInputElement);
    expect(await within(drawer).findByText('Could not save. Try again.')).toBeInTheDocument();
  });
});
