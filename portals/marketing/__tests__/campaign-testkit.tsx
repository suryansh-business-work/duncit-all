import type { ReactNode } from 'react';
import type { MockedResponse } from '@apollo/client/testing';
import { act, screen } from '@testing-library/react';
import { Route, Routes, useLocation } from 'react-router';
import { PUBLIC_APP_SETTINGS } from '@duncit/app-settings';
import { ConfirmProvider } from '@duncit/dialogs';
import { flush, renderWithProviders } from './testkit';

/** The admin's formats and zone, as every page reads them. */
export const appSettingsMock: MockedResponse = {
  request: { query: PUBLIC_APP_SETTINGS },
  result: {
    data: {
      publicAppSettings: {
        __typename: 'PublicAppSettings',
        date_format: 'd MMM yyyy',
        time_format: 'HH:mm',
        time_zone: 'Asia/Kolkata',
        time_source: 'BROWSER',
        custom_time: null,
        custom_time_set_at: null,
        server_time: null,
        min_signup_age: 18,
        draft_retention_days: 30,
        happening_nearby_days: 7,
      },
    },
  },
  maxUsageCount: 100,
};

function Whereabouts() {
  const { pathname, search } = useLocation();
  return <output data-testid="location">{`${pathname}${search}`}</output>;
}

interface Options {
  mocks?: MockedResponse[];
  /** The address the page is opened at. */
  entry?: string;
  /** The address it lives at, when that has a parameter. */
  path?: string;
}

/** A campaign page as the console mounts it: at its address, with a confirm dialog above it, and where it goes to next on show. */
export const renderCampaigns = (page: ReactNode, { mocks = [], entry = '/page', path = entry.split('?')[0] }: Options = {}) =>
  renderWithProviders(
    <ConfirmProvider>
      <Routes>
        <Route path={path} element={page} />
        <Route path="*" element={<div>elsewhere</div>} />
      </Routes>
      <Whereabouts />
    </ConfirmProvider>,
    { mocks: [appSettingsMock, ...mocks], initialEntries: [entry] },
  );

/** Lets what was asked on arrival — the admin's formats among it — be answered. */
export const settled = () => act(flush);

/** Where the console is now, query string and all. */
export const whereabouts = (): string => screen.getByTestId('location').textContent ?? '';
