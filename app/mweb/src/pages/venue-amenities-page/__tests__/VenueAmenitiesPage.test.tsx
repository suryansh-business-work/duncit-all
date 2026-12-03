import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { fallbackT } from '../../../i18n/fallback';
import { setupConfig, setupVenue } from '../../venue-setup-shared/__tests__/fixtures';
import VenueAmenitiesPage from '..';

const h = vi.hoisted(() => ({ frame: {} as Record<string, unknown>, body: {} as Record<string, unknown>, save: vi.fn() }));

vi.mock('../../venue-setup-shared/VenueSetupFrame', () => ({
  default: (props: { title: string; hint: string; testId: string; children: (v: unknown, r: () => Promise<unknown>) => ReactNode }) => {
    h.frame = props;
    return <div data-testid={props.testId}>{props.children({ id: 'v7', venue_name: 'Loft', status: 'PENDING' }, vi.fn())}</div>;
  },
}));
vi.mock('../../venue-setup-shared/VenueSetupBody', () => ({
  default: (props: { venueId: string; testId: string; children: (setup: unknown) => ReactNode }) => {
    h.body = props;
    return <>{props.children({ venue: setupVenue(), config: setupConfig(), save: h.save })}</>;
  },
}));
vi.mock('../AmenitiesCard', () => ({
  default: (props: { venue: { id: string }; save: unknown }) => (
    <p data-testid="amenities-card" data-venue={props.venue.id} data-save={String(props.save === h.save)} />
  ),
}));

describe('VenueAmenitiesPage', () => {
  it('frames the picked venue under Amenities & Security and loads its setup into the card', () => {
    render(<VenueAmenitiesPage />);
    expect(h.frame).toMatchObject({
      title: fallbackT('mweb.studioOptions.amenities'),
      hint: fallbackT('mweb.studioOptions.amenitiesHint'),
      testId: 'venue-amenities-page',
    });
    expect(h.body).toMatchObject({ venueId: 'v7', testId: 'venue-amenities' });
    expect(screen.getByTestId('amenities-card')).toHaveAttribute('data-save', 'true');
  });
});
