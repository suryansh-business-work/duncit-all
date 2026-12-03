import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { fallbackT } from '../../../i18n/fallback';
import { setupConfig, setupVenue } from '../../venue-setup-shared/__tests__/fixtures';
import VenueTypeCapacityPage from '..';

const SETTINGS = { operating_hours: { open: '10:00', close: '22:00' }, weekly_off_days: [1], holidays: [] };
const h = vi.hoisted(() => ({ frame: {} as Record<string, unknown>, body: {} as Record<string, unknown>, refetch: vi.fn(), save: vi.fn() }));

vi.mock('../../venue-setup-shared/VenueSetupFrame', () => ({
  default: (props: { title: string; hint: string; testId: string; children: (v: unknown, r: () => Promise<unknown>) => ReactNode }) => {
    h.frame = props;
    return <div data-testid={props.testId}>{props.children({ id: 'v7', venue_name: 'Loft', status: 'APPROVED', settings: SETTINGS }, h.refetch)}</div>;
  },
}));
vi.mock('../../venue-setup-shared/VenueSetupBody', () => ({
  default: (props: { venueId: string; testId: string; children: (setup: unknown) => ReactNode }) => {
    h.body = props;
    return <>{props.children({ venue: setupVenue(), config: setupConfig(), save: h.save })}</>;
  },
}));
vi.mock('../type-capacity-form', () => ({
  TypeCapacityForm: (props: { save: unknown }) => <p data-testid="type-capacity-form" data-save={String(props.save === h.save)} />,
}));
vi.mock('../opening-hours-form', () => ({
  OpeningHoursForm: (props: { venueId: string; settings: unknown; onSaved: () => void }) => (
    <button
      type="button"
      data-testid="opening-hours-form"
      data-venue={props.venueId}
      data-settings={JSON.stringify(props.settings)}
      onClick={props.onSaved}
    />
  ),
}));

describe('VenueTypeCapacityPage', () => {
  it('shows the type & capacity card from the venue’s setup and the hours card from its settings', () => {
    render(<VenueTypeCapacityPage />);
    expect(h.frame).toMatchObject({
      title: fallbackT('mweb.studioOptions.typeCapacity'),
      hint: fallbackT('mweb.studioOptions.typeCapacityHint'),
      testId: 'venue-type-capacity-page',
    });
    expect(h.body).toMatchObject({ venueId: 'v7', testId: 'venue-type-capacity' });
    expect(screen.getByTestId('type-capacity-form')).toHaveAttribute('data-save', 'true');
    const hours = screen.getByTestId('opening-hours-form');
    expect(hours).toHaveAttribute('data-venue', 'v7');
    expect(JSON.parse(hours.getAttribute('data-settings') ?? '')).toEqual(SETTINGS);
    fireEvent.click(hours);
    expect(h.refetch).toHaveBeenCalledTimes(1);
  });
});
