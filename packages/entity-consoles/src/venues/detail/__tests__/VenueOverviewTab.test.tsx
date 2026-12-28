import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import VenueOverviewTab from '../VenueOverviewTab';
import { makeVenue } from './fixtures';

// The food card reads the venue's food offers itself; its own suite covers it.
vi.mock('../VenueFoodCard', () => ({ default: () => null }));

describe('VenueOverviewTab', () => {
  it('tells staff what the venue still has to fill', () => {
    const venue = makeVenue({
      setup_progress: {
        percent: 92,
        ready: false,
        sections: [{ key: 'TYPE_CAPACITY', required: true, done: 1, total: 2, missing: ['CAPACITY'] }],
      },
    });
    render(<VenueOverviewTab venue={venue} />);
    expect(screen.getByText('Venue setup')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: '92% done' })).toBeInTheDocument();
    expect(screen.getByText('Not filled: Capacity')).toBeInTheDocument();
  });

  it('leaves the card out when the answer carries no progress', () => {
    render(<VenueOverviewTab venue={makeVenue({ setup_progress: null })} />);
    expect(screen.queryByText('Venue setup')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Record' })).toBeInTheDocument();
  });
});
