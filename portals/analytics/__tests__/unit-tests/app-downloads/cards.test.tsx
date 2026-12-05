import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { GraphQLError } from 'graphql';
import ConversionPanel from '../../../src/pages/app-downloads/ConversionPanel';
import HealthStrip from '../../../src/pages/app-downloads/HealthStrip';
import StoreHealthCard from '../../../src/pages/app-downloads/StoreHealthCard';
import { DOWNLOAD_CONVERSION } from '../../../src/pages/app-downloads/queries';
import { byTestId, mount, waitUntil } from '../../dom';
import { AD, conversion, fill, integrationStatus, lead, storeIntegration, unconfiguredIos, type ConversionFixture } from '../../mocks/app-downloads';

// The cards format dates with the admin's date settings, read through Apollo;
// with no settings answered they use the defaults.
const withApollo = (ui: ReactElement, mocks: MockedResponse[] = []) =>
  mount(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      {ui}
    </MockedProvider>,
  );

const chip = (id: string) => byTestId(`app-downloads-health-chip-${id}`);
const announced = (card: HTMLElement) => card.querySelector('[role="status"]')?.textContent;

describe('StoreHealthCard', () => {
  it('names a healthy store, the day it has published through in its own zone, its age and both syncs, with no setup link', async () => {
    await withApollo(<StoreHealthCard store={storeIntegration()} />);
    const card = byTestId('app-downloads-health-android');
    const text = card.textContent ?? '';
    expect(text).toContain(AD['analytics.appDownloads.platform.android']);
    expect(chip('android').textContent).toBe(AD['analytics.appDownloads.health.ok']);
    expect(chip('android').className).toContain('MuiChip-colorSuccess');
    expect(text).toContain(lead('analytics.appDownloads.card.reportedThrough'));
    expect(text).toContain('(America/Los_Angeles)');
    expect(text).toContain(fill('analytics.appDownloads.card.dataAge', { days: 2 }));
    expect(text).toContain(lead('analytics.appDownloads.card.lastSuccess'));
    expect(text).toContain(lead('analytics.appDownloads.card.nextSync'));
    expect(text).not.toContain(lead('analytics.appDownloads.card.missing'));
    expect(announced(card)).toBe('');
    expect(card.querySelector('a')).toBeNull();
  });

  it('shows an age of 0 days — today is a real age, not a missing one', async () => {
    await withApollo(<StoreHealthCard store={storeIntegration({ data_age_days: 0 })} />);
    expect(byTestId('app-downloads-health-android').textContent).toContain(fill('analytics.appDownloads.card.dataAge', { days: 0 }));
  });

  it('for a store not connected: nothing published, never synced, no age or next sync, what is missing, and where to set it', async () => {
    await withApollo(<StoreHealthCard store={unconfiguredIos()} />);
    const card = byTestId('app-downloads-health-ios');
    const text = card.textContent ?? '';
    expect(chip('ios').textContent).toBe(AD['analytics.appDownloads.health.notConfigured']);
    expect(chip('ios').className).toContain('MuiChip-colorDefault');
    expect(text).toContain(AD['analytics.appDownloads.card.notPublished']);
    expect(text).toContain(AD['analytics.appDownloads.card.neverSynced']);
    expect(text).not.toContain(lead('analytics.appDownloads.card.dataAge'));
    expect(text).not.toContain(lead('analytics.appDownloads.card.nextSync'));
    expect(text).toContain(fill('analytics.appDownloads.card.missing', { fields: 'key_id, private_key' }));
    const link = card.querySelector('a');
    expect(link?.getAttribute('href')).toBe('https://tech.example.test/?selectedtab_category=APP_STORE_CONNECT');
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.textContent).toBe(AD['analytics.appDownloads.card.setup']);
  });

  it('lists no missing settings once the store is configured, even if the server still names some', async () => {
    await withApollo(<StoreHealthCard store={storeIntegration({ configured: true, missing: ['bucket'] })} />);
    expect(byTestId('app-downloads-health-android').textContent).not.toContain(lead('analytics.appDownloads.card.missing'));
  });

  it('announces the store’s own reason only while the sync is failing', async () => {
    await withApollo(<StoreHealthCard store={storeIntegration({ health: 'FAILING', last_error: 'HTTP 403: denied' })} />);
    const card = byTestId('app-downloads-health-android');
    expect(announced(card)).toBe('HTTP 403: denied');
    expect(chip('android').textContent).toBe(AD['analytics.appDownloads.health.failing']);
    expect(chip('android').className).toContain('MuiChip-colorError');
    expect(card.querySelector('a')).not.toBeNull();
  });

  it('announces nothing for a failing store that gave no reason', async () => {
    await withApollo(<StoreHealthCard store={storeIntegration({ health: 'FAILING', last_error: null })} />);
    expect(announced(byTestId('app-downloads-health-android'))).toBe('');
  });

  it('keeps an old error quiet once the store is only late', async () => {
    await withApollo(<StoreHealthCard store={storeIntegration({ health: 'STALE', last_error: 'HTTP 500' })} />);
    expect(announced(byTestId('app-downloads-health-android'))).toBe('');
    expect(chip('android').textContent).toBe(AD['analytics.appDownloads.health.stale']);
    expect(chip('android').className).toContain('MuiChip-colorWarning');
  });

  it('names a store waiting for its first data, with no setup link when none is offered', async () => {
    await withApollo(<StoreHealthCard store={storeIntegration({ health: 'WAITING', setup_url: null })} />);
    expect(chip('android').textContent).toBe(AD['analytics.appDownloads.health.waiting']);
    expect(chip('android').className).toContain('MuiChip-colorInfo');
    expect(byTestId('app-downloads-health-android').querySelector('a')).toBeNull();
  });
});

describe('HealthStrip', () => {
  it('shows a card per store, then what Duncit saw itself with its last first open', async () => {
    await withApollo(<HealthStrip status={integrationStatus()} />);
    const strip = byTestId('app-downloads-health');
    expect(strip.querySelector('[data-testid="app-downloads-health-android"]')).not.toBeNull();
    expect(strip.querySelector('[data-testid="app-downloads-health-ios"]')).not.toBeNull();
    const seen = byTestId('app-downloads-observed').textContent ?? '';
    expect(seen).toContain(AD['analytics.appDownloads.card.observedTitle']);
    expect(seen).toContain(fill('analytics.appDownloads.card.installsTracked', { count: '1,250' }));
    expect(seen).toContain(lead('analytics.appDownloads.card.lastFirstOpen'));
    expect(seen).not.toContain(AD['analytics.appDownloads.card.noFirstOpen']);
  });

  it('says no first open has been recorded yet', async () => {
    await withApollo(<HealthStrip status={integrationStatus([storeIntegration()], { installs_tracked: 0, last_first_open_at: null })} />);
    const seen = byTestId('app-downloads-observed').textContent ?? '';
    expect(seen).toContain(AD['analytics.appDownloads.card.noFirstOpen']);
    expect(seen).toContain(fill('analytics.appDownloads.card.installsTracked', { count: '0' }));
    expect(seen).not.toContain(lead('analytics.appDownloads.card.lastFirstOpen'));
  });
});

describe('ConversionPanel', () => {
  const range = { from: '2026-11-01', to: '2026-11-30' };
  const conversionMock = (data: ConversionFixture): MockedResponse => ({
    request: { query: DOWNLOAD_CONVERSION, variables: { ...range, platform: 'ANDROID' } },
    result: { data: { getDownloadConversion: data } },
  });
  const value = (field: string) => byTestId(`app-downloads-conversion-${field}`).querySelector('p')?.textContent;

  it('shows each estimate as a percentage, explained with the counts behind it', async () => {
    await withApollo(<ConversionPanel {...range} platform="ANDROID" />, [conversionMock(conversion({ first_open_to_sign_in_pct: 12.34 }))]);
    await waitUntil(() => expect(value('download_to_registration_pct')).toBe('25%'));
    expect(value('first_open_to_sign_in_pct')).toBe('12.3%');
    expect(value('registration_to_phone_verified_pct')).toBe('75%');
    expect(byTestId('app-downloads-conversion-download_to_registration_pct').textContent).toContain(
      fill('analytics.appDownloads.conversion.downloadToRegistrationHint', { appRegistrations: 50, downloads: 200 })
    );
    expect(byTestId('app-downloads-conversion-first_open_to_sign_in_pct').textContent).toContain(
      fill('analytics.appDownloads.conversion.firstOpenToSignInHint', { signedIn: 90, firstOpens: 180 })
    );
    expect(byTestId('app-downloads-conversion-registration_to_phone_verified_pct').textContent).toContain(
      fill('analytics.appDownloads.conversion.registrationToVerifiedHint', { verified: 45, registrations: 60 })
    );
  });

  it('says an estimate is not available yet instead of a number made from half the data', async () => {
    await withApollo(<ConversionPanel {...range} platform="ANDROID" />, [
      conversionMock(conversion({ download_to_registration_pct: null, store_first_time: null, registration_to_phone_verified_pct: 0 })),
    ]);
    await waitUntil(() => expect(value('download_to_registration_pct')).toBe(AD['analytics.appDownloads.conversion.unavailable']));
    // Zero is a real rate, not a missing one; a missing download count reads as a dash.
    expect(value('registration_to_phone_verified_pct')).toBe('0%');
    expect(byTestId('app-downloads-conversion-download_to_registration_pct').textContent).toContain(
      fill('analytics.appDownloads.conversion.downloadToRegistrationHint', { appRegistrations: 50, downloads: '—' })
    );
  });

  it('says why the read failed, and shows no estimate', async () => {
    await withApollo(<ConversionPanel {...range} platform="ANDROID" />, [
      { request: { query: DOWNLOAD_CONVERSION, variables: { ...range, platform: 'ANDROID' } }, result: { errors: [new GraphQLError('Not allowed')] } },
    ]);
    const panel = byTestId('app-downloads-conversion');
    await waitUntil(() => expect(panel.querySelector('[role="alert"]')?.textContent).toContain('Not allowed'));
    expect(panel.textContent).toContain(AD['analytics.appDownloads.conversion.title']);
    expect(panel.querySelector('[data-testid^="app-downloads-conversion-"]')).toBeNull();
  });
});
