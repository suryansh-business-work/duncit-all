/** The pod's map: built from the place's own words, absent when the place is unknown. */
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import PodLocationMap from '../PodLocationMap';

vi.mock('../../../utils/mapEmbed', () => ({
  mapEmbedUrl: (query: string) => `https://maps.example/embed?q=${encodeURIComponent(query)}`,
  mapSearchUrl: (query: string) => `https://maps.example/search?q=${encodeURIComponent(query)}`,
}));

describe('PodLocationMap', () => {
  it.each([undefined, null, '   '])('renders nothing for the location %o', (locationName) => {
    const { container } = render(<PodLocationMap locationName={locationName} zoneName="Gomti Nagar" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('searches by zone, location and pincode, and opens the same place in Maps', () => {
    render(<PodLocationMap locationName="Lucknow" zoneName="Gomti Nagar" pincode="226010" />);
    const query = encodeURIComponent('Gomti Nagar, Lucknow, 226010, India');
    expect(screen.getByTestId('pod-location-map-frame')).toHaveAttribute('src', `https://maps.example/embed?q=${query}`);
    expect(screen.getByTestId('pod-location-map-open')).toHaveAttribute('href', `https://maps.example/search?q=${query}`);
    expect(screen.getByTestId('pod-location-map-open')).toHaveAttribute('target', '_blank');
  });

  it('leaves out the parts it does not know', () => {
    render(<PodLocationMap locationName="Lucknow" />);
    expect(screen.getByTestId('pod-location-map-frame')).toHaveAttribute(
      'src',
      `https://maps.example/embed?q=${encodeURIComponent('Lucknow, India')}`,
    );
  });
});
