import type { ReactElement, ReactNode } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { ConfirmProvider, NotifyHost } from '@duncit/dialogs';
import { notetakerFallbackT } from '../src/i18n';

/** Where the router is now, so a test can see a navigation happen. */
function Where() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

/** What a portal gives the package: the router, the pickers' date library, the confirm dialog and the toasts. */
export function renderWithProviders(ui: ReactElement, { route = '/notetaker', path = '*' }: { route?: string; path?: string } = {}) {
  const Portal = ({ children }: Readonly<{ children: ReactNode }>) => (
    <MemoryRouter initialEntries={[route]}>
      <LocalizationProvider dateAdapter={AdapterDateFns}>
        <ConfirmProvider>
          <Routes>
            <Route path={path} element={children} />
          </Routes>
          <Where />
          <NotifyHost />
        </ConfirmProvider>
      </LocalizationProvider>
    </MemoryRouter>
  );
  return render(ui, { wrapper: Portal });
}

/** The English copy for a key, as the screen shows it. */
export const en = (key: string, options?: Parameters<typeof notetakerFallbackT>[1]) => notetakerFallbackT(key, options);
