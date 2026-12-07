import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ConfirmProvider } from '@duncit/dialogs';

import { fallbackT } from '../src/i18n';

/**
 * What each host portal gives the workspace: a router (tabs live in the URL)
 * and the confirm dialog. No locale provider: the package's own copy is what
 * renders, the same fallback a portal shows before its server copy arrives.
 */
export function renderWithProviders(ui: ReactElement, initialEntries: string[] = ['/']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ConfirmProvider>{ui}</ConfirmProvider>
    </MemoryRouter>,
  );
}

/** The English copy for a key, as the screen shows it. */
export const en = (key: string, vars?: Record<string, string | number>) => fallbackT(key, vars ? { vars } : undefined);
