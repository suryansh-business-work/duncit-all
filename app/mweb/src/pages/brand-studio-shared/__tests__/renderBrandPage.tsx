import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { ThemeProvider } from '@mui/material/styles';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { LocaleProvider } from '@duncit/app-settings';
import { ConfirmProvider } from '@duncit/dialogs';
import { scriptedLink, type ScriptedAnswer, type SentOperation } from '@duncit/brand-studio/test-link';
import { theme } from '../../../theme';
import { MWEB_FALLBACK_FLAT } from '../../../i18n/fallback';

function Where() {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{pathname + search}</output>;
}

/** A brand page in mWeb's own words, answered operation by operation; `where` shows the address. */
export function renderBrandPage(
  page: ReactElement,
  { path, route, answers }: { path: string; route: string | { pathname: string; state?: unknown }; answers: Readonly<Record<string, ScriptedAnswer>> },
) {
  const sent: SentOperation[] = [];
  render(
    <MockedProvider link={scriptedLink(answers, sent)}>
      <LocaleProvider fallback={MWEB_FALLBACK_FLAT}>
        <ThemeProvider theme={theme}>
          <LocalizationProvider dateAdapter={AdapterDateFns}>
            <MemoryRouter initialEntries={[route]}>
              <ConfirmProvider>
                <Routes>
                  <Route path={path} element={page} />
                  <Route path="*" element={null} />
                </Routes>
                <Where />
              </ConfirmProvider>
            </MemoryRouter>
          </LocalizationProvider>
        </ThemeProvider>
      </LocaleProvider>
    </MockedProvider>,
  );
  return sent;
}
