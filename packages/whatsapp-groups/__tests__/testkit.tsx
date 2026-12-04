import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';

/** The panel inside a mocked Apollo client: answers come from `mocks` only. */
export const renderWithProviders = (ui: ReactElement, options: { mocks?: MockedResponse[] } = {}) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={options.mocks ?? []}>
      {ui}
    </MockedProvider>,
  );
