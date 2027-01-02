import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ExternalVenueNotice from '../ExternalVenueNotice';

const venue = { name: 'Chai Courtyard', image_urls: ['https://img/a.jpg', 'https://img/b.jpg'] };

describe('the external venue notice', () => {
  it('warns the member who manages the venue, and shows the host’s photos', () => {
    render(<ExternalVenueNotice venue={venue} />);
    const notice = screen.getByTestId('external-venue-notice');
    expect(notice).toHaveTextContent('External venue, chosen by the host');
    expect(notice).toHaveTextContent('Duncit does not own or manage it.');
    expect(screen.getAllByRole('img', { name: 'Photo of Chai Courtyard' })).toHaveLength(2);
  });

  it.each([
    ['before payment', { venue, compact: true }],
    ['when the host added none', { venue: { ...venue, image_urls: [] } }],
  ])('keeps to the warning %s', (_when, props) => {
    render(<ExternalVenueNotice {...props} />);
    expect(screen.getByTestId('external-venue-notice')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Photo of Chai Courtyard' })).not.toBeInTheDocument();
  });
});
