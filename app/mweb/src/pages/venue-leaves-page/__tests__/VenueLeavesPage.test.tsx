import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { fallbackT } from '../../../i18n/fallback';
import type { SetupListVenue } from '../../venue-setup-shared/queries';
import VenueLeavesPage from '..';

const h = vi.hoisted(() => ({ venue: undefined as unknown, refetch: vi.fn(), frame: {} as Record<string, unknown> }));

vi.mock('../../venue-setup-shared/VenueSetupFrame', () => ({
  default: (props: { title: string; hint: string; testId: string; children: (v: unknown, r: () => Promise<unknown>) => ReactNode }) => {
    h.frame = props;
    return <div data-testid={props.testId}>{props.children(h.venue, h.refetch)}</div>;
  },
}));
vi.mock('../VenueLeavesCard', () => ({
  default: (props: { venueId: string; holidays: string[]; onSaved: () => void }) => (
    <button type="button" data-testid="leaves-card" data-venue={props.venueId} data-holidays={props.holidays.join()} onClick={props.onSaved} />
  ),
}));

const venue = (settings: SetupListVenue['settings']): SetupListVenue => ({ id: 'v1', venue_name: 'Loft', status: 'APPROVED', settings });

describe('VenueLeavesPage', () => {
  it('frames the picked venue under Leaves & Holidays and hands the card its saved dates', () => {
    h.venue = venue({ holidays: ['2027-03-10'] });
    render(<VenueLeavesPage />);
    expect(h.frame).toMatchObject({ title: fallbackT('mweb.studioOptions.leaves'), hint: fallbackT('partners.venueSetup.leavesIntro') });
    const card = screen.getByTestId('leaves-card');
    expect(card).toHaveAttribute('data-venue', 'v1');
    expect(card).toHaveAttribute('data-holidays', '2027-03-10');
    fireEvent.click(card);
    expect(h.refetch).toHaveBeenCalledTimes(1);
  });

  it('starts an empty list for a venue with no settings saved', () => {
    h.venue = venue(null);
    render(<VenueLeavesPage />);
    expect(screen.getByTestId('leaves-card')).toHaveAttribute('data-holidays', '');
  });
});
