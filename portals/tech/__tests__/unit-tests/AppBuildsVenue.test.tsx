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
import { APP_BUILDS_TABLE, APP_BUILDS_TABLE_CRM, APP_BUILDS_TABLE_OF, APP_BUILDS_TABLE_VENUE, submitsToPlayStore } from '../../src/pages/app-builds/queries';

/** Mobile Applications → Venue Studio → Builds: the venue owners' public app, beside the member app and Duncit CRM. */

beforeEach(() => {
  resetOps();
  seen.tableIds = [];
  ops.tableRows = [appBuild({ build_name: 'duncit-venue-android-v1.0.0.apk' })];
  ops.q = {
    AppBuildTriggerConfig: {
      data: {
        appBuildTriggerConfig: { configured: true, repository: 'org/repo', production_ref: 'main', staging_ref: 'staging', reports_to: 'https://api.example.test' },
      },
    },
  };
});

describe('Venue Studio builds', () => {
  it('lists only Venue Studio Android builds, in a table of its own, released publicly like the member app', async () => {
    renderWithProviders(<AppBuildsPage platform="ANDROID" app="VENUE" />);
    expect(await screen.findByRole('heading', { name: 'Venue Studio Android Builds' })).toBeInTheDocument();
    expect(seen.document).toBe(APP_BUILDS_TABLE_VENUE);
    expect(seen.variables).toEqual({ platform: 'ANDROID', app_env: null });
    expect(seen.tableIds).toContain('tech-app-builds-venue');
    expect(await screen.findByTestId('app-builds-play-production-push')).not.toHaveTextContent('Private production');
  });

  it('creates a Venue Studio Android build of the APK and the AAB, never submitted to a store from here', async () => {
    ops.mut.TriggerAppBuild = vi.fn().mockResolvedValue({ data: { triggerAppBuild: { build: { build_no: 'DUN-BLD-20' } } } });
    renderWithProviders(<AppBuildsPage platform="ANDROID" app="VENUE" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Create build' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('checkbox', { name: 'APK' })).toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: 'AAB' })).toBeChecked();
    expect(within(dialog).queryByRole('checkbox', { name: /Google Play/i })).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create build' }));
    await waitFor(() => expect(mutation('TriggerAppBuild')).toHaveBeenCalled());
    expect(mutation('TriggerAppBuild').mock.calls[0][0].variables.input).toEqual({
      platform: 'ANDROID',
      app: 'VENUE',
      app_env: 'PRODUCTION',
      artifacts: ['APK', 'AAB'],
      submit_to_play_store: false,
      ref: 'main',
    });
  });

  it('lists Venue Studio iOS builds on their own page, with the public App Store wording', async () => {
    ops.tableRows = [appBuild({ platform: 'IOS', build_name: 'duncit-venue-ios-v1.0.0.ipa' })];
    renderWithProviders(<AppBuildsPage platform="IOS" app="VENUE" />);
    expect(await screen.findByRole('heading', { name: 'Venue Studio iOS Builds' })).toBeInTheDocument();
    expect(seen.document).toBe(APP_BUILDS_TABLE_VENUE);
    expect(seen.tableIds).toContain('tech-app-builds-venue-ios');
    expect(await screen.findByTestId('app-builds-app-store-app_store-push')).not.toHaveTextContent('Custom app review');
  });
});

describe('what tells the applications apart', () => {
  it('gives each application its own builds document, and only the member app a store submission', () => {
    expect(APP_BUILDS_TABLE_OF).toEqual({ DUNCIT: APP_BUILDS_TABLE, CRM: APP_BUILDS_TABLE_CRM, VENUE: APP_BUILDS_TABLE_VENUE });
    expect(submitsToPlayStore('DUNCIT')).toBe(true);
    expect(submitsToPlayStore('CRM')).toBe(false);
    expect(submitsToPlayStore('VENUE')).toBe(false);
  });

  it('names every application’s builds per platform', () => {
    const t = (key: string) => key;
    expect(appBuildsHeading(t, 'ANDROID', 'DUNCIT')).toEqual({ title: 'tech.appBuilds.androidTitle', subtitle: 'tech.appBuilds.androidSubtitle' });
    expect(appBuildsHeading(t, 'IOS', 'DUNCIT')).toEqual({ title: 'tech.appBuilds.iosTitle', subtitle: 'tech.appBuilds.iosSubtitle' });
    expect(appBuildsHeading(t, 'ANDROID', 'CRM')).toEqual({ title: 'tech.appBuilds.crmTitle', subtitle: 'tech.appBuilds.crmSubtitle' });
    expect(appBuildsHeading(t, 'IOS', 'CRM')).toEqual({ title: 'tech.appBuilds.crmIosTitle', subtitle: 'tech.appBuilds.crmIosSubtitle' });
    expect(appBuildsHeading(t, 'ANDROID', 'VENUE')).toEqual({ title: 'tech.appBuilds.venueTitle', subtitle: 'tech.appBuilds.venueSubtitle' });
    expect(appBuildsHeading(t, 'IOS', 'VENUE')).toEqual({ title: 'tech.appBuilds.venueIosTitle', subtitle: 'tech.appBuilds.venueIosSubtitle' });
  });
});
