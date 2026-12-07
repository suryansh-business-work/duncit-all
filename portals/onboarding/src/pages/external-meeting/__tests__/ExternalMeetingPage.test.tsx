import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fill } from '@duncit/earn-meeting';
import { copy, english } from '@duncit/earn-meeting/testing';
import { urlConfigs } from '../../../config/url-configs';
import ExternalMeetingPage from '../ExternalMeetingPage';
import { roleToKind } from '../role-kind';
import { api } from './booking-harness';

afterEach(() => vi.unstubAllGlobals());

const openLink = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/external/meeting-schedule/:role" element={<ExternalMeetingPage />} />
      </Routes>
    </MemoryRouter>,
  );

describe('roleToKind', () => {
  it.each([
    ['club-admin', 'CLUB_ADMIN'],
    ['venue', 'VENUE'],
    ['host', 'HOST'],
    ['brand', 'ECOMM'],
    ['freelancer', 'FREELANCER'],
  ])('books a %s link as a %s call', (role, kind) => {
    expect(roleToKind(role)).toBe(kind);
  });

  it.each([undefined, '', 'ecomm', 'HOST', 'toString', '__proto__'])('knows no call for the role %s', (role) => {
    expect(roleToKind(role)).toBeNull();
  });
});

describe('ExternalMeetingPage', () => {
  it('opens the booking for a known role, with no sign-in and no console chrome', async () => {
    const calls = api();
    openLink('/external/meeting-schedule/venue');
    expect(screen.getByRole('heading', { level: 1, name: english('earnRoles.page.bookingHeading') })).toBeInTheDocument();
    expect(screen.getByText(fill(copy.progress, { current: 1, total: 4 }))).toBeInTheDocument();
    expect(await screen.findByRole('option', { name: 'Arts' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(calls.fetchMock.mock.calls[0][0]).toBe(urlConfigs.graphqlUrl);
  });

  it('says the link is not valid for an unknown role, and points back to Earn with Duncit', () => {
    const calls = api();
    openLink('/external/meeting-schedule/astronaut');
    expect(screen.getByRole('alert')).toHaveTextContent(english('earnRoles.booking.external.invalidTitle'));
    expect(screen.getByText(english('earnRoles.booking.external.invalidText'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: copy.doneHome })).toHaveAttribute('href', urlConfigs.earnwithUrl);
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(calls.calls).toEqual([]);
  });
});
