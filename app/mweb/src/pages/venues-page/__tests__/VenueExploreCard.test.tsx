import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import VenueExploreCard, { type ExploreVenue } from '../VenueExploreCard';

const baseVenue = (over: Partial<ExploreVenue> = {}): ExploreVenue => ({
  id: 'v-1',
  venue_name: 'Grand Hall',
  venue_type: 'Banquet',
  capacity: 200,
  cover_image_url: null,
  city: 'Mumbai',
  locality: 'Andheri',
  pod_count: 5,
  ...over,
});

describe('VenueExploreCard', () => {
  it('renders the name, type pill, location and facts', () => {
    render(<VenueExploreCard venue={baseVenue()} onOpen={vi.fn()} />);
    expect(screen.getByText('Grand Hall')).toBeInTheDocument();
    expect(screen.getByText('Banquet')).toBeInTheDocument();
    expect(screen.getByText('Up to 200')).toBeInTheDocument();
    expect(screen.getByText('5 pods')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Grand Hall, Banquet, Andheri · Mumbai, Up to 200, 5 pods' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Andheri · Mumbai')).toBeInTheDocument();
  });

  it('names the first amenity among the facts', () => {
    render(<VenueExploreCard venue={baseVenue({ amenities: ['Parking', 'AC'] })} onOpen={vi.fn()} />);
    expect(screen.getByText('Parking')).toBeInTheDocument();
    expect(screen.queryByText('AC')).toBeNull();
  });

  it('fires onOpen when the card action area is clicked', () => {
    const onOpen = vi.fn();
    render(<VenueExploreCard venue={baseVenue()} onOpen={onOpen} />);
    fireEvent.click(screen.getByTestId('venue-card-v-1'));
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it('renders the cover image when a url is provided', () => {
    render(
      <VenueExploreCard
        venue={baseVenue({ cover_image_url: 'https://img.test/x.jpg' })}
        onOpen={vi.fn()}
      />,
    );
    const img = screen.getByAltText('Grand Hall') as HTMLImageElement;
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute('src', 'https://img.test/x.jpg');
  });

  it('shows the storefront fallback icon and no meta/location when data is absent', () => {
    const { container } = render(
      <VenueExploreCard
        venue={baseVenue({
          venue_type: null,
          capacity: null,
          pod_count: null,
          city: null,
          locality: null,
          cover_image_url: null,
        })}
        onOpen={vi.fn()}
      />,
    );
    // Only the name renders; meta and location are omitted.
    expect(screen.getByText('Grand Hall')).toBeInTheDocument();
    expect(screen.queryByTestId('venue-card-facts-v-1')).not.toBeInTheDocument();
    expect(screen.queryByText(/·/)).not.toBeInTheDocument();
    // Fallback icon renders (svg present, no img).
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')).toBeInTheDocument();
  });

  it('joins location with only the available part', () => {
    render(
      <VenueExploreCard
        venue={baseVenue({ locality: null, venue_type: null, capacity: null, pod_count: null })}
        onOpen={vi.fn()}
      />,
    );
    expect(screen.getByText('Mumbai')).toBeInTheDocument();
  });

  it('ends the location with the state, as the native card does', () => {
    render(<VenueExploreCard venue={baseVenue({ state: 'MH' })} onOpen={vi.fn()} />);
    expect(screen.getByText('Andheri · Mumbai · MH')).toBeInTheDocument();
  });
});
