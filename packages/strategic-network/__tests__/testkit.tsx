import type { ReactElement, ReactNode } from 'react';
import { render } from '@testing-library/react';
import { ConfirmProvider, NotifyHost } from '@duncit/dialogs';
import { fallbackT } from '../src/i18n';

/** What a portal gives the network: the confirm dialog and the toasts. The bundled copy is what renders. */
const Portal = ({ children }: Readonly<{ children: ReactNode }>) => (
  <ConfirmProvider>
    {children}
    <NotifyHost />
  </ConfirmProvider>
);

export const renderWithProviders = (ui: ReactElement) => render(ui, { wrapper: Portal });

/** The English copy for a key, as the screen shows it. */
export const en = (key: string, options?: Parameters<typeof fallbackT>[1]) => fallbackT(key, options);
