/** Privacy & data: the page's title over the tracking choices and the data copy. */
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import PrivacyPage from '..';

vi.mock('../TrackingChoicesCard', () => ({ default: () => <div data-testid="privacy-tracking-card" /> }));
vi.mock('../DataExportCard', () => ({ default: () => <div data-testid="privacy-data-card" /> }));

describe('PrivacyPage', () => {
  it('names the page, then offers the tracking choices before the data copy', () => {
    render(<PrivacyPage />);
    const page = screen.getByTestId('privacy-page');
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    expect([...page.children].slice(1).map((child) => child.getAttribute('data-testid'))).toEqual([
      'privacy-tracking-card',
      'privacy-data-card',
    ]);
  });
});
