import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';
import { appBuild } from '../mocks/app-builds.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));
const seen = vi.hoisted(() => ({ document: null as unknown, variables: null as unknown, tableIds: [] as string[] }));
vi.mock('@duncit/table', async (io) => {
  const actual = await io<typeof import('@duncit/table')>();
  const { ops: o } = await import('../mocks/ops');
  return {
    ...actual,
    DuncitTable: (props: Parameters<typeof actual.DuncitTable>[0]) => {
      seen.tableIds.push(props.tableId);
      return <actual.DuncitTable {...props} />;
    },
    useApolloTableFetch: (_client: unknown, document: unknown, _field: string, options: { extraVariables: unknown }) => {
      seen.document = document;
      seen.variables = options.extraVariables;
      return async () => ({ rows: o.tableRows, total: o.tableRows.length });
    },
  };
});

import AppBuildsPage from '../../src/pages/app-builds';
import { appBuildsHeading } from '../../src/pages/app-builds/heading';
import {
  APP_BUILDS_TABLE,
  APP_BUILDS_TABLE_CRM,
  APP_BUILDS_TABLE_STUDIO,
  appBuildsTableOf,
  submitsToPlayStore,
  type AppBuildApp,
} from '../../src/pages/app-builds/queries';

/**
 * Mobile Applications → a studio app → Builds: Venue Studio, Host Studio, Club Admin Studio,
 * Brand Studio and Gig Jobs, public apps beside the member app and Duncit CRM.
 */

const STUDIO_APPS: [AppBuildApp, string, string][] = [
  ['VENUE', 'Venue Studio', 'venue'],
  ['HOST', 'Host Studio', 'host'],
  ['CLUB', 'Club Admin Studio', 'club'],
  ['BRAND', 'Brand Studio', 'brand'],
  ['GIG', 'Gig Jobs', 'gig'],
];

beforeEach(() => {
  resetOps();
  seen.tableIds = [];
  ops.tableRows = [appBuild({ build_name: 'duncit-studio-android-v1.0.0.apk' })];
  ops.q = {
    AppBuildTriggerConfig: {
      data: {
        appBuildTriggerConfig: { configured: true, repository: 'org/repo', production_ref: 'main', staging_ref: 'staging', reports_to: 'https://api.example.test' },
      },
    },
  };
});

describe.each(STUDIO_APPS)('%s builds', (app, name, id) => {
  it(`lists only ${name} Android builds, in a table of its own, released publicly like the member app`, async () => {
    renderWithProviders(<AppBuildsPage platform="ANDROID" app={app} />);
    expect(await screen.findByRole('heading', { name: `${name} Android Builds` })).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`^Every APK and AAB of the ${name} by Duncit Android app \\(studio-android-build workflow\\)`))).toBeInTheDocument();
    expect(seen.document).toBe(APP_BUILDS_TABLE_STUDIO);
    expect(seen.variables).toEqual({ platform: 'ANDROID', app_env: null, app });
    expect(seen.tableIds).toContain(`tech-app-builds-${id}`);
    expect(await screen.findByTestId('app-builds-play-production-push')).not.toHaveTextContent('Private production');
  });

  it(`creates a ${name} Android build of the APK and the AAB, never submitted to a store from here`, async () => {
    ops.mut.TriggerAppBuild = vi.fn().mockResolvedValue({ data: { triggerAppBuild: { build: { build_no: 'DUN-BLD-20' } } } });
    renderWithProviders(<AppBuildsPage platform="ANDROID" app={app} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Create build' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('checkbox', { name: 'APK' })).toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: 'AAB' })).toBeChecked();
    expect(within(dialog).queryByRole('checkbox', { name: /Google Play/i })).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create build' }));
    await waitFor(() => expect(mutation('TriggerAppBuild')).toHaveBeenCalled());
    expect(mutation('TriggerAppBuild').mock.calls[0][0].variables.input).toEqual({
      platform: 'ANDROID',
      app,
      app_env: 'PRODUCTION',
      artifacts: ['APK', 'AAB'],
      submit_to_play_store: false,
      ref: 'main',
    });
  });

  it(`lists ${name} iOS builds on their own page, with the public App Store wording`, async () => {
    ops.tableRows = [appBuild({ platform: 'IOS', build_name: 'duncit-studio-ios-v1.0.0.ipa' })];
    renderWithProviders(<AppBuildsPage platform="IOS" app={app} />);
    expect(await screen.findByRole('heading', { name: `${name} iOS Builds` })).toBeInTheDocument();
    expect(seen.document).toBe(APP_BUILDS_TABLE_STUDIO);
    expect(seen.variables).toEqual({ platform: 'IOS', app_env: null, app });
    expect(seen.tableIds).toContain(`tech-app-builds-${id}-ios`);
    expect(await screen.findByTestId('app-builds-app-store-app_store-push')).not.toHaveTextContent('Custom app review');
  });
});

describe('what tells the applications apart', () => {
  it('keeps the member app’s and Duncit CRM’s own builds documents, and names a studio app in the variables', () => {
    expect(appBuildsTableOf('DUNCIT')).toEqual({ document: APP_BUILDS_TABLE, variables: {} });
    expect(appBuildsTableOf('CRM')).toEqual({ document: APP_BUILDS_TABLE_CRM, variables: {} });
    for (const [app] of STUDIO_APPS) expect(appBuildsTableOf(app)).toEqual({ document: APP_BUILDS_TABLE_STUDIO, variables: { app } });
    expect(submitsToPlayStore('DUNCIT')).toBe(true);
    expect(submitsToPlayStore('CRM')).toBe(false);
    for (const [app] of STUDIO_APPS) expect(submitsToPlayStore(app)).toBe(false);
  });

  it('names every application’s builds per platform, a studio app by its own name', () => {
    const t = (key: string, options?: { vars: Record<string, string> }) => (options ? `${key}:${options.vars.app}` : key);
    expect(appBuildsHeading(t, 'ANDROID', 'DUNCIT')).toEqual({ title: 'tech.appBuilds.androidTitle:techMobile.appDuncit', subtitle: 'tech.appBuilds.androidSubtitle:techMobile.appDuncit' });
    expect(appBuildsHeading(t, 'IOS', 'CRM')).toEqual({ title: 'tech.appBuilds.crmIosTitle:techMobile.appDuncitCrm', subtitle: 'tech.appBuilds.crmIosSubtitle:techMobile.appDuncitCrm' });
    expect(appBuildsHeading(t, 'ANDROID', 'HOST')).toEqual({ title: 'tech.appBuilds.studioTitle:techMobile.appHostStudio', subtitle: 'tech.appBuilds.studioSubtitle:techMobile.appHostStudio' });
    expect(appBuildsHeading(t, 'IOS', 'GIG')).toEqual({ title: 'tech.appBuilds.studioIosTitle:techMobile.appGigJobs', subtitle: 'tech.appBuilds.studioIosSubtitle:techMobile.appGigJobs' });
  });
});
