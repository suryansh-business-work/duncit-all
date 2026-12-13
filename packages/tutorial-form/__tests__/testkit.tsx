import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { TUTORIAL_STUDIO_APPS } from '../src/apps';

/** Where the router is now, so a test can follow a link. */
function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname}</div>;
}

/** A component inside a mocked Apollo client (answers come from `mocks` only) and a memory router. */
export const renderWithProviders = (ui: ReactElement, mocks: MockedResponse[] = []) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <MemoryRouter>
        <Routes>
          <Route path="*" element={ui} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </MockedProvider>,
  );

export const studioAppsMock = (): MockedResponse => ({
  request: { query: TUTORIAL_STUDIO_APPS },
  result: {
    data: {
      studioApps: [
        { __typename: 'StudioApp', app: 'VENUE', studio: 'venue', name: 'Duncit Venue' },
        { __typename: 'StudioApp', app: 'HOST', studio: 'host', name: 'Duncit Host' },
      ],
    },
  },
});
