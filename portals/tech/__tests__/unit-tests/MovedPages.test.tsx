import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import GoogleAnalyticsMovedPage from '../../src/pages/moved/GoogleAnalyticsMovedPage';
import Msg91MovedPage from '../../src/pages/moved/Msg91MovedPage';

/** A link that leaves for another console, in a new tab that cannot reach back. */
function expectOpens(testId: string, href: string, name: RegExp) {
  const open = screen.getByTestId(testId);
  expect(open).toHaveAccessibleName(name);
  expect(open).toHaveAttribute('href', href);
  expect(open).toHaveAttribute('target', '_blank');
  expect(open).toHaveAttribute('rel', 'noopener noreferrer');
}

describe('GoogleAnalyticsMovedPage', () => {
  it('says Google Analytics moved and links to it in the Analytics console', () => {
    render(<GoogleAnalyticsMovedPage />);
    expect(screen.getByRole('heading', { name: 'Google Analytics moved to the Analytics portal' })).toBeInTheDocument();
    expect(screen.getByText(/now live in the Analytics portal/)).toBeInTheDocument();
    // A test run is a dev build, so the sibling console is the local one.
    expectOpens('google-analytics-moved-open', 'http://localhost:2037/google-analytics', /Open Google Analytics in Analytics/);
  });
});

describe('Msg91MovedPage', () => {
  it.each(['/msg91-otp', '/msg91-otp/logs', '/msg91-otp/analytics?from=2026-11-01', '/msg91-otp/settings'])(
    'says the menu moved and opens %s at the same address in Communications',
    (address) => {
      render(
        <MemoryRouter initialEntries={[address]}>
          <Msg91MovedPage />
        </MemoryRouter>,
      );
      expect(screen.getByRole('heading', { name: 'MSG91 OTP Logs moved to the Communications portal' })).toBeInTheDocument();
      expectOpens('msg91-moved-open', `http://localhost:2035${address}`, /Open MSG91 OTP Logs in Communications/);
    },
  );
});
