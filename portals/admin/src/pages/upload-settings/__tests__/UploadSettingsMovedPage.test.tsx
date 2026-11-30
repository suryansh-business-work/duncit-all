import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import UploadSettingsMovedPage from '../UploadSettingsMovedPage';

describe('UploadSettingsMovedPage', () => {
  it('says the settings moved and links to the same page in the Uploads console', () => {
    render(<UploadSettingsMovedPage to="/settings/mobile" />);

    expect(screen.getByRole('heading', { name: 'Upload Settings moved to the Uploads portal' })).toBeInTheDocument();
    expect(screen.getByText(/now live in the Uploads portal/)).toBeInTheDocument();
    const open = screen.getByRole('link', { name: /Open Upload Settings in Uploads/ });
    // A test run is a dev build, so the sibling console is the local one.
    expect(open).toHaveAttribute('href', 'http://localhost:2050/settings/mobile');
    expect(open).toHaveAttribute('target', '_blank');
    expect(open).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('keeps each surface on its own page', () => {
    render(<UploadSettingsMovedPage to="/settings/mweb" />);

    expect(screen.getByTestId('upload-settings-moved-open')).toHaveAttribute('href', 'http://localhost:2050/settings/mweb');
  });
});
