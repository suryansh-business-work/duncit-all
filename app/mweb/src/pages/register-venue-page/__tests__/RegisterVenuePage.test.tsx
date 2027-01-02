import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { MockedProvider } from '@apollo/client/testing/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VenueRegistrationProps } from '@duncit/venue-registration';
import RegisterVenuePage from '..';

const shown = vi.hoisted(() => ({ status: undefined as string | undefined }));

/** The shared registration has its own suite; it prints what this page hands it. */
vi.mock('@duncit/venue-registration', () => ({
  VenueRegistration: ({ venueId, header, onSubmitted, intro }: VenueRegistrationProps) => (
    <section>
      {header({ title: 'Cafe Mocha', status: shown.status })}
      <p data-testid="intro">{intro}</p>
      <output data-testid="opened">{venueId ?? 'new'}</output>
      <button type="button" onClick={() => onSubmitted('v9')}>
        submitted
      </button>
    </section>
  ),
}));

function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>;
}

const open = (path: string) =>
  render(
    <MockedProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/register-venue/new" element={<RegisterVenuePage />} />
          <Route path="/register-venue/:venueId" element={<RegisterVenuePage />} />
        </Routes>
        <Where />
      </MemoryRouter>
    </MockedProvider>,
  );

afterEach(() => {
  shown.status = undefined;
});

describe('RegisterVenuePage', () => {
  it('starts a new application, with no status yet', () => {
    open('/register-venue/new');
    expect(screen.getByTestId('opened')).toHaveTextContent('new');
    expect(screen.getByRole('heading', { name: 'Cafe Mocha' })).toBeInTheDocument();
    expect(screen.getByTestId('intro')).toHaveTextContent('Complete each section, then submit your space for review.');
    expect(screen.queryByTestId('register-venue-status')).not.toBeInTheDocument();
  });

  it('opens the named venue and says where its application stands', () => {
    shown.status = 'SUBMITTED';
    open('/register-venue/v1');
    expect(screen.getByTestId('opened')).toHaveTextContent('v1');
    expect(screen.getByTestId('register-venue-status')).toHaveTextContent('SUBMITTED');
  });

  it('stays in the app after submitting, on the venue’s own page', () => {
    open('/register-venue/new');
    fireEvent.click(screen.getByRole('button', { name: 'submitted' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/register-venue/v9');
    expect(screen.getByTestId('opened')).toHaveTextContent('v9');
  });
});
