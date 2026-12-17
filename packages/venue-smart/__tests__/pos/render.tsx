/**
 * The package's mount for the counter, kitchen board and POS settings suites:
 * Apollo behind a link that answers by operation name, the confirm dialog host
 * and the notice host (so toasts can be read), as the Partners console and
 * mWeb put above a page. No router: the tools take navigation as callbacks.
 */
import '@duncit/table/test-setup';
import type { ReactElement } from 'react';
import type { ApolloLink } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing/react';
import { render } from '@testing-library/react';
import { vi } from 'vitest';
import { ConfirmProvider, NotifyHost } from '@duncit/dialogs';

/** A logger whose every call a test can read. */
export const testLogger = () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() });

export function renderWithLink(ui: ReactElement, link: ApolloLink) {
  return render(
    <MockedProvider link={link}>
      <ConfirmProvider>
        {ui}
        <NotifyHost />
      </ConfirmProvider>
    </MockedProvider>,
  );
}
