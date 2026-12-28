import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { fallbackT } from '../../../i18n/fallback';
import VenueOpeningHoursPage from '..';

const SETTINGS = { operating_hours: { open: '10:00', close: '22:00' }, weekly_off_days: [1], holidays: [] };
const h = vi.hoisted(() => ({ frame: {} as Record<string, unknown>, card: {} as Record<string, unknown>, refetch: vi.fn() }));

vi.mock('../../venue-setup-shared/VenueSetupFrame', () => ({
  default: (props: { testId: string; children: (v: unknown, r: () => Promise<unknown>) => ReactNode }) => {
    h.frame = props;
    return <div data-testid={props.testId}>{props.children({ id: 'v7', venue_name: 'Loft', status: 'APPROVED', settings: SETTINGS }, h.refetch)}</div>;
  },
}));
vi.mock('@duncit/availability-calendar', () => ({
  OpeningHoursCard: (props: Record<string, unknown>) => {
    h.card = props;
    return <p data-testid="hours" />;
  },
}));

describe('VenueOpeningHoursPage', () => {
  it('shows the shared hours card with the picked venue’s settings, re-reading the venues once saved', () => {
    render(<VenueOpeningHoursPage />);
    expect(h.frame).toMatchObject({
      title: fallbackT('mweb.studioOptions.openingHours'),
      hint: fallbackT('mweb.studioOptions.openingHoursHint'),
      testId: 'venue-opening-hours-page',
    });
    expect(screen.getByTestId('hours')).toBeInTheDocument();
    expect(h.card).toEqual({ venueId: 'v7', settings: SETTINGS, onSaved: h.refetch });
  });
});
