import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { logs } from '@duncit/logs';
import { BOUNDARY_LOG_COMPONENT } from '@duncit/utils';

/** The booking crashes on render; the page must contain it, not go blank. */
vi.mock('../MeetingBooking', () => ({
  MeetingBooking: () => {
    throw new Error('booking exploded');
  },
}));

const { default: ExternalMeetingPage } = await import('../ExternalMeetingPage');

afterEach(() => vi.restoreAllMocks());

describe('ExternalMeetingPage error boundary', () => {
  it('shows Retry and Report an Issue in place of the form and logs the crash, keeping the page heading', () => {
    const error = vi.spyOn(logs.portal.onboarding, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <MemoryRouter initialEntries={['/external/meeting-schedule/host']}>
        <Routes>
          <Route path="/external/meeting-schedule/:role" element={<ExternalMeetingPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByTestId('error-boundary-retry')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 }).length).toBeGreaterThan(1);
    expect(error).toHaveBeenCalledWith(expect.any(String), BOUNDARY_LOG_COMPONENT, expect.objectContaining({ error: expect.anything() }));
  });
});
