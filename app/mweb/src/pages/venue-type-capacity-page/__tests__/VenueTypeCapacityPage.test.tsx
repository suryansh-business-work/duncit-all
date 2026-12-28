import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { fallbackT } from '../../../i18n/fallback';
import VenueTypeCapacityPage from '..';

const SETTINGS = null;
const h = vi.hoisted(() => ({ frame: {} as Record<string, unknown>, card: {} as Record<string, unknown>, refetch: vi.fn() }));

vi.mock('../../venue-setup-shared/VenueSetupFrame', () => ({
  default: (props: { testId: string; children: (v: unknown, r: () => Promise<unknown>) => ReactNode }) => {
    h.frame = props;
    return <div data-testid={props.testId}>{props.children({ id: 'v7', venue_name: 'Loft', status: 'APPROVED', settings: SETTINGS }, h.refetch)}</div>;
  },
}));
vi.mock('@duncit/availability-calendar', () => ({
  VenueTypeSpaces: (props: Record<string, unknown>) => {
    h.card = props;
    return <p data-testid="spaces" />;
  },
}));

describe('VenueTypeCapacityPage', () => {
  it('shows the shared Type & Capacity editor for the picked venue, uploading as mWeb', () => {
    render(<VenueTypeCapacityPage />);
    expect(h.frame).toMatchObject({
      title: fallbackT('mweb.studioOptions.typeCapacity'),
      hint: fallbackT('mweb.studioOptions.typeCapacityHint'),
      testId: 'venue-type-capacity-page',
    });
    expect(screen.getByTestId('spaces')).toBeInTheDocument();
    expect(h.card).toEqual({ venueId: 'v7', surface: 'MWEB' });
  });
});
