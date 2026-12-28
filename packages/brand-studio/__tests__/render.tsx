/** The providers both apps put above the brand pages: Apollo, theme, words, dates, dialogs, the API origin and the router. */
import type { ReactElement, ReactNode } from 'react';
import type { ApolloLink } from '@apollo/client';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { ConfirmProvider } from '@duncit/dialogs';
import { LocaleProvider } from '@duncit/app-settings';
import {
  AD_REQUEST_BUNDLE,
  DIRECTORY_BUNDLE,
  flattenCatalogue,
  MWEB_BUNDLE,
  PACKAGING_BUNDLE,
  PARTNERS_BUNDLE,
  SHELL_BUNDLE,
  UI_BUNDLE,
} from '@duncit/i18n';
import { BrandStudioHost } from '../src/host';

const theme = createTheme();
const WORDS = Object.assign(
  {},
  ...[SHELL_BUNDLE, MWEB_BUNDLE, PARTNERS_BUNDLE, UI_BUNDLE, PACKAGING_BUNDLE, DIRECTORY_BUNDLE, AD_REQUEST_BUNDLE].map(flattenCatalogue),
);

/** The API server these suites pretend to talk to. */
export const API_ORIGIN = 'https://api.duncit.test';

export interface InitialRoute {
  pathname: string;
  search?: string;
  state?: unknown;
}

export interface RenderOptions {
  mocks?: readonly MockedResponse[];
  /** A custom link; wins over `mocks`. */
  link?: ApolloLink;
  route?: string | InitialRoute;
  /** The route pattern the element is mounted at, so `useParams` resolves. */
  path?: string;
}

/** Shows where the router currently is, so a test can assert a navigation. */
function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

function ProviderTree({ options, children }: Readonly<{ options: RenderOptions; children: ReactNode }>) {
  const { mocks = [], link, route = '/', path } = options;
  const routed = path ? (
    <Routes>
      <Route path={path} element={children} />
      <Route path="*" element={null} />
    </Routes>
  ) : (
    children
  );
  return (
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks} link={link}>
      <ThemeProvider theme={theme}>
        <LocaleProvider fallback={WORDS}>
          <LocalizationProvider dateAdapter={AdapterDateFns}>
            <MemoryRouter initialEntries={[route]}>
              <ConfirmProvider>
                <BrandStudioHost apiOrigin={API_ORIGIN}>{routed}</BrandStudioHost>
                <LocationProbe />
              </ConfirmProvider>
            </MemoryRouter>
          </LocalizationProvider>
        </LocaleProvider>
      </ThemeProvider>
    </MockedProvider>
  );
}

export function renderWithProviders(ui: ReactElement, options: RenderOptions = {}) {
  const view = render(<ProviderTree options={options}>{ui}</ProviderTree>);
  return { ...view, rerenderWith: (next: ReactElement) => view.rerender(<ProviderTree options={options}>{next}</ProviderTree>) };
}
