import { fireEvent, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { PricingCalendarCard } from '@/components/venue-pricing/PricingCalendarCard';
import { VenuePricingModel } from '@/generated/graphql/graphql';
import type { SavedPricing } from '@/forms/venue-pricing';
import type { BookingDay } from '@/hooks/useVenueBookingCalendar';
import { renderWithProviders } from '@/utils/test-utils';

const pricing = (over: Partial<SavedPricing> = {}): SavedPricing => ({
  model: VenuePricingModel.PerPax,
  configured: true,
  base_rate: 300,
  min_pax: 1,
  max_pax: 0,
  min_hours: 1,
  max_hours: 0,
  booking_increment_minutes: 60,
  slots: [],
  operating_hours: [],
  price_rules: [],
  deposit: 0,
  cleaning_fee: 0,
  pet_fee: 0,
  gst_enabled: false,
  blocked_dates: [],
  ...over,
});
const slotDay: BookingDay = {
  date: '2031-02-12',
  closed_reason: null,
  busy: [],
  slots: [
    {
      start: '2031-02-12T04:30:00.000Z',
      end: '2031-02-12T06:30:00.000Z',
      price: 900,
      available: true,
    },
    {
      start: '2031-02-12T08:30:00.000Z',
      end: '2031-02-12T10:30:00.000Z',
      price: 900,
      available: true,
    },
  ],
};

const mount = (saved: SavedPricing, days: ReadonlyMap<string, BookingDay> = new Map()) => {
  const onPickDay = jest.fn();
  const onShift = jest.fn();
  renderWithProviders(
    <PricingCalendarCard
      anchor={new Date(2031, 1, 10)}
      onShift={onShift}
      canGoPrev
      modelLabel="Per guest"
      pricing={saved}
      days={days}
      blocked={new Set()}
      holidays={new Set()}
      todayKey="2031-02-10"
      selectedDay="2031-02-12"
      onPickDay={onPickDay}
      isLoading={false}
      error={null}
    />,
  );
  return { onPickDay, onShift };
};

describe('PricingCalendarCard — with prices', () => {
  it("keeps its own heading, shows the model and each day's rate, and no hint line", () => {
    mount(pricing());
    expect(screen.getByText('Pricing calendar')).toBeOnTheScreen();
    expect(screen.getByTestId('pricing-calendar-model')).toHaveTextContent('Model: Per guest');
    expect(screen.getByTestId('pricing-day-2031-02-12').props['aria-label']).toMatch(
      /^2031-02-12, .*300/,
    );
    expect(screen.getByTestId('pricing-day-2031-02-12').props['aria-checked']).toBe(true);
    expect(screen.queryByTestId('pricing-calendar-hint')).toBeNull();
  });

  it('shows no rate while the pricing is not set up', () => {
    mount(pricing({ configured: false }));
    expect(screen.getByTestId('pricing-day-2031-02-12').props['aria-label']).toBe('2031-02-12');
  });

  it("counts a slot venue's slots instead of a rate, and nothing on a day without slots", () => {
    mount(pricing({ model: VenuePricingModel.PerSlot }), new Map([['2031-02-12', slotDay]]));
    expect(screen.getByTestId('pricing-day-2031-02-12').props['aria-label']).toBe(
      '2031-02-12, 2 slots',
    );
    expect(screen.getByTestId('pricing-day-2031-02-13').props['aria-label']).toBe('2031-02-13');
  });

  it('hands a picked day and a month shift to its owner', () => {
    const { onPickDay, onShift } = mount(pricing());
    fireEvent.press(screen.getByTestId('pricing-day-2031-02-13'));
    expect(onPickDay).toHaveBeenCalledWith('2031-02-13');
    fireEvent.press(screen.getByTestId('pricing-calendar-prev'));
    fireEvent.press(screen.getByTestId('pricing-calendar-next'));
    expect(onShift.mock.calls).toEqual([[-1], [1]]);
  });
});

describe('PricingCalendarCard — with or without its card', () => {
  const mountFlat = (flat?: boolean) =>
    renderWithProviders(
      <PricingCalendarCard
        flat={flat}
        anchor={new Date(2031, 1, 10)}
        onShift={jest.fn()}
        canGoPrev
        modelLabel={null}
        pricing={null}
        days={new Map()}
        blocked={new Set()}
        holidays={new Set()}
        todayKey="2031-02-10"
        selectedDay={null}
        onPickDay={jest.fn()}
        isLoading={false}
        error={null}
      />,
    );
  const drawn = () => StyleSheet.flatten(screen.getByTestId('pricing-calendar').props.style);

  it('sits in a padded card by default', () => {
    mountFlat();
    expect(drawn()).toMatchObject({ paddingTop: 12, paddingLeft: 12 });
  });

  it('draws the month on the page itself when flat', () => {
    mountFlat(true);
    expect(drawn()).toMatchObject({ paddingTop: 0, paddingLeft: 0, borderTopWidth: 0 });
    expect(screen.getByTestId('pricing-day-2031-02-12')).toBeOnTheScreen();
  });
});
