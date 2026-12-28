/** The providers both apps put above the form: Apollo, theme, words, dates, dialogs and the router. */
import type { ReactElement, ReactNode } from 'react';
import type { ApolloLink } from '@apollo/client';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ConfirmProvider } from '@duncit/dialogs';
import { LocaleProvider } from '@duncit/app-settings';
import { flattenCatalogue, PARTNERS_BUNDLE, SHELL_BUNDLE, UI_BUNDLE, VENUE_FOOD_OWNER_BUNDLE } from '@duncit/i18n';

const theme = createTheme();
const WORDS = Object.assign({}, ...[SHELL_BUNDLE, PARTNERS_BUNDLE, UI_BUNDLE, VENUE_FOOD_OWNER_BUNDLE].map(flattenCatalogue));

export interface RenderOptions {
  mocks?: readonly MockedResponse[];
  /** A custom link; wins over `mocks`. */
  link?: ApolloLink;
  route?: string;
}

function ProviderTree({ options, children }: Readonly<{ options: RenderOptions; children: ReactNode }>) {
  const { mocks = [], link, route = '/' } = options;
  return (
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks} link={link}>
      <ThemeProvider theme={theme}>
        <LocaleProvider fallback={WORDS}>
          <LocalizationProvider dateAdapter={AdapterDateFns}>
            <MemoryRouter initialEntries={[route]}>
              <ConfirmProvider>{children}</ConfirmProvider>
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
