import type { ReactElement, ReactNode } from 'react';
import { render } from '@testing-library/react';
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter, Routes } from 'react-router';
import { ColorModeProvider } from '@duncit/shell';

interface Options {
  mocks?: MockedResponse[];
  initialEntries?: string[];
  /** Pass <Route .../> children to mount the UI behind a path pattern. */
  routes?: ReactNode;
}

/**
 * Renders a component inside what every host portal gives the builder: Apollo
 * (mocked), the Duncit theme and an in-memory router. No LocaleProvider: the
 * package's own copy (the AI and shell bundles) is what the tests read, the
 * same fallback a portal shows before its server copy arrives.
 */
export function renderWithProviders(ui: ReactElement, options: Options = {}) {
  const { mocks = [], initialEntries = ['/'], routes } = options;
  return render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <ColorModeProvider>
        <MemoryRouter initialEntries={initialEntries}>{routes ? <Routes>{routes}</Routes> : ui}</MemoryRouter>
      </ColorModeProvider>
    </MockedProvider>
  );
}
