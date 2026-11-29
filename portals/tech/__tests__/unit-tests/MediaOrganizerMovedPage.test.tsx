import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import MediaOrganizerMovedPage from '../../src/pages/media-organizer';

describe('MediaOrganizerMovedPage', () => {
  it('says the organizer moved and links to it in the Uploads console', () => {
    render(<MediaOrganizerMovedPage />);

    expect(screen.getByRole('heading', { name: 'Media Organizer moved to the Uploads portal' })).toBeInTheDocument();
    expect(screen.getByText(/now lives in the Uploads portal/)).toBeInTheDocument();
    const open = screen.getByTestId('media-organizer-moved-open');
    expect(open).toHaveAccessibleName(/Open the Media Organizer in Uploads/);
    // A test run is a dev build, so the sibling console is the local one.
    expect(open).toHaveAttribute('href', 'http://localhost:2050/organizer');
    expect(open).toHaveAttribute('target', '_blank');
    expect(open).toHaveAttribute('rel', 'noopener noreferrer');
  });
});
