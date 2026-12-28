import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import type { VenueRegistrationProps } from '@duncit/venue-registration';
import RegisterVenuePage from './RegisterVenuePage';
import { renderWithProviders } from '../__tests__/render';

const shown = vi.hoisted(() => ({ status: undefined as string | undefined }));

/** The shared registration has its own suite; it prints what this page hands it. */
vi.mock('@duncit/venue-registration', () => ({
  VenueRegistration: ({ venueId, current, header, onSubmitted }: VenueRegistrationProps) => (
    <section>
      {header({ title: 'Cafe Mocha', status: shown.status })}
      <output data-testid="opened">{`${venueId ?? 'new'}:${String(current)}`}</output>
      <button type="button" onClick={() => onSubmitted('v9')}>
        submitted
      </button>
    </section>
  ),
}));

const mount = (route: string, path = route) => renderWithProviders(<RegisterVenuePage />, { route, path });
const opened = () => screen.getByTestId('opened').textContent;

afterEach(() => {
  cleanup();
  shown.status = undefined;
});

describe('RegisterVenuePage', () => {
  it('opens a new application, the current venue or a named one by its address', () => {
    mount('/register-venue/new');
    expect(opened()).toBe('new:false');
    cleanup();
    mount('/register-venue/current');
    expect(opened()).toBe('new:true');
    cleanup();
    mount('/register-venue/v1', '/register-venue/:venueId');
    expect(opened()).toBe('v1:false');
  });

  it('heads the page with the venue, and shows no status before it has one', () => {
    mount('/register-venue/new');
    expect(screen.getByRole('heading', { name: 'Cafe Mocha' })).toBeTruthy();
    expect(screen.getByText('Complete each section, then submit your space for review.')).toBeTruthy();
    expect(screen.queryByTestId('register-venue-status')).toBeNull();
  });

  it.each(['APPROVED', 'SUBMITTED'])('shows where the application stands: %s', (status) => {
    shown.status = status;
    mount('/register-venue/new');
    expect(screen.getByTestId('register-venue-status').textContent).toBe(status);
  });

  it('moves to the submitted venue’s own page', async () => {
    mount('/register-venue/v1', '/register-venue/:venueId');
    fireEvent.click(screen.getByRole('button', { name: 'submitted' }));
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/register-venue/v9'));
  });
});
