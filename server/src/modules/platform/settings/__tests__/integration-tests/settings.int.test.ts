import { settingsService } from '../../settings.service';
import { settingsResolvers } from '../../settings.resolver';
import { AppSettingsModel, FeatureFlagModel } from '../../settings.model';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { makeContext } from '@test/harness';
import {
  getReopenWindowZone,
  setReopenWindowZone,
  DEFAULT_REOPEN_ZONE,
} from '@modules/support/reopenWindow';

describe('settingsService integration', () => {
  afterEach(() => setReopenWindowZone(DEFAULT_REOPEN_ZONE));

  it('creates the app-settings singleton and updates formats', async () => {
    const initial = await settingsService.getAppSettings();
    expect(initial.date_format).toBeTruthy();
    expect(initial.time_zone).toBe('Asia/Kolkata');

    const updated = await settingsService.updateAppSettings({ date_format: 'yyyy-MM-dd' });
    expect(updated.date_format).toBe('yyyy-MM-dd');

    const pub = await settingsService.getPublicAppSettings();
    expect(pub.date_format).toBe('yyyy-MM-dd');
    expect(pub.time_zone).toBe('Asia/Kolkata');
  });

  it('keeps Happening nearby to a week by default, clamps an edit to 1–60 days and serves it publicly', async () => {
    expect((await settingsService.getPublicAppSettings()).happening_nearby_days).toBe(7);

    expect((await settingsService.updateAppSettings({ happening_nearby_days: 14 })).happening_nearby_days).toBe(14);
    expect((await settingsService.getPublicAppSettings()).happening_nearby_days).toBe(14);

    expect((await settingsService.updateAppSettings({ happening_nearby_days: 500 })).happening_nearby_days).toBe(60);
    expect((await settingsService.updateAppSettings({ happening_nearby_days: 0 })).happening_nearby_days).toBe(7);
  });

  it('defaults the time source to SERVER and stamps every public read with server_time', async () => {
    const pub = await settingsService.getPublicAppSettings();
    expect(pub.time_source).toBe('SERVER');
    expect(pub.custom_time).toBeNull();
    expect(pub.custom_time_set_at).toBeNull();
    // server_time is the server's clock at response time — clients tick from it.
    expect(Math.abs(Date.parse(pub.server_time) - Date.now())).toBeLessThan(60_000);
  });

  it('stamps custom_time_set_at when a custom anchor is saved, and clears both on null', async () => {
    const before = Date.now();
    const saved = await settingsService.updateAppSettings({
      time_source: 'CUSTOM',
      custom_time: '2030-06-15T10:00:00.000Z',
    });
    expect(saved.time_source).toBe('CUSTOM');
    expect(saved.custom_time).toBe('2030-06-15T10:00:00.000Z');
    // The save-stamp is the SERVER's real clock, not the anchor.
    expect(Date.parse(saved.custom_time_set_at as string)).toBeGreaterThanOrEqual(before);

    // An unusable anchor is rejected rather than stored as Invalid Date.
    const junk = await settingsService.updateAppSettings({ custom_time: 'not-a-date' });
    expect(junk.custom_time).toBeNull();
    expect(junk.custom_time_set_at).toBeNull();

    // Clearing the anchor clears its stamp too.
    await settingsService.updateAppSettings({ custom_time: '2030-06-15T10:00:00.000Z' });
    const cleared = await settingsService.updateAppSettings({ custom_time: null });
    expect(cleared.custom_time).toBeNull();
    expect(cleared.custom_time_set_at).toBeNull();

    await settingsService.updateAppSettings({ time_source: 'SERVER' });
  });

  it('clamps the venue-cancel Account Health penalty, keeping 0 as a legal value', async () => {
    // Nothing saved yet: the getter falls back to the default.
    expect(await settingsService.getVenueCancelHealthPenalty()).toBe(5);

    const set = await settingsService.updateAppSettings({ venue_cancel_health_penalty: 12 });
    expect(set.venue_cancel_health_penalty).toBe(12);
    expect(await settingsService.getVenueCancelHealthPenalty()).toBe(12);

    // 0 disables the penalty — a `|| DEFAULT` cleaner would silently restore 5.
    const zero = await settingsService.updateAppSettings({ venue_cancel_health_penalty: 0 });
    expect(zero.venue_cancel_health_penalty).toBe(0);
    expect(await settingsService.getVenueCancelHealthPenalty()).toBe(0);

    // Out of range clamps to 0..100; fractions floor.
    expect(
      (await settingsService.updateAppSettings({ venue_cancel_health_penalty: 250 }))
        .venue_cancel_health_penalty
    ).toBe(100);
    expect(
      (await settingsService.updateAppSettings({ venue_cancel_health_penalty: -7 }))
        .venue_cancel_health_penalty
    ).toBe(0);
    expect(
      (await settingsService.updateAppSettings({ venue_cancel_health_penalty: 7.9 }))
        .venue_cancel_health_penalty
    ).toBe(7);

    // Unusable input falls back to the default rather than storing NaN.
    expect(
      (await settingsService.updateAppSettings({ venue_cancel_health_penalty: 'abc' as never }))
        .venue_cancel_health_penalty
    ).toBe(5);

    // Public read: this is what the partner cancel dialog shows the venue owner.
    expect((await settingsService.getPublicAppSettings()).venue_cancel_health_penalty).toBe(5);
  });

  it('caps free-pod spot cancellations at 5 by default, keeps at least 1 and floors fractions', async () => {
    // Nothing saved yet: the getter and the admin read both fall back to 5.
    expect(await settingsService.getMaxFreeSpotCancellations()).toBe(5);
    expect((await settingsService.getAppSettings()).max_free_spot_cancellations).toBe(5);

    const set = await settingsService.updateAppSettings({ max_free_spot_cancellations: 2 });
    expect(set.max_free_spot_cancellations).toBe(2);
    expect(await settingsService.getMaxFreeSpotCancellations()).toBe(2);

    expect(
      (await settingsService.updateAppSettings({ max_free_spot_cancellations: 3.8 })).max_free_spot_cancellations
    ).toBe(3);
    // Negative clamps to the minimum of 1 — never "no cancels at all".
    expect(
      (await settingsService.updateAppSettings({ max_free_spot_cancellations: -4 })).max_free_spot_cancellations
    ).toBe(1);
    // 0 and junk are unusable input and fall back to the default rather than storing 0 or NaN.
    expect(
      (await settingsService.updateAppSettings({ max_free_spot_cancellations: 0 })).max_free_spot_cancellations
    ).toBe(5);
    expect(
      (await settingsService.updateAppSettings({ max_free_spot_cancellations: 'abc' as never }))
        .max_free_spot_cancellations
    ).toBe(5);
    expect(await settingsService.getMaxFreeSpotCancellations()).toBe(5);
  });

  it('serves the default spot-cancel cap when the stored value is missing or below the minimum', async () => {
    await settingsService.getAppSettings(); // seed the singleton
    // Raw driver writes — Mongoose would fill the default / refuse min 1.
    await AppSettingsModel.collection.updateOne(
      { singleton_key: 'app' },
      { $unset: { max_free_spot_cancellations: '' } }
    );
    expect(await settingsService.getMaxFreeSpotCancellations()).toBe(5);
    expect((await settingsService.getAppSettings()).max_free_spot_cancellations).toBe(5);

    await AppSettingsModel.collection.updateOne(
      { singleton_key: 'app' },
      { $set: { max_free_spot_cancellations: -2 } }
    );
    expect(await settingsService.getMaxFreeSpotCancellations()).toBe(1);
  });

  it('the model refuses a spot-cancel cap below 1', async () => {
    const doc = new AppSettingsModel({ singleton_key: 'validate-only', max_free_spot_cancellations: 0 });
    const error = doc.validateSync();
    expect(error?.errors.max_free_spot_cancellations?.kind).toBe('min');
    expect(new AppSettingsModel({ singleton_key: 'validate-ok' }).max_free_spot_cancellations).toBe(5);
  });

  it('defaults the venue-cancel penalty when the stored value is missing', async () => {
    await settingsService.getAppSettings(); // seed the singleton
    // Raw driver write — Mongoose would fill the schema default back in.
    await AppSettingsModel.collection.updateOne(
      { singleton_key: 'app' },
      { $unset: { venue_cancel_health_penalty: '' } }
    );

    expect(await settingsService.getVenueCancelHealthPenalty()).toBe(5);
    expect((await settingsService.getAppSettings()).venue_cancel_health_penalty).toBe(5);
    expect((await settingsService.getPublicAppSettings()).venue_cancel_health_penalty).toBe(5);
  });

  it('replaces occasional icons, normalising slugs and dropping unusable rows', async () => {
    const saved = await settingsService.updateOccasionalIcons([
      {
        slug: '  Diwali ',
        label: 'Diwali',
        starts_at: '2026-11-05T00:00:00.000Z',
        ends_at: '2026-11-12T00:00:00.000Z',
        icon_url: ' https://cdn/diwali.png ',
      },
      // Dropped: no slug.
      { slug: '   ', starts_at: '2026-01-01T00:00:00.000Z', ends_at: '2026-01-02T00:00:00.000Z' },
      // Dropped: unusable dates.
      { slug: 'junk', starts_at: 'not-a-date', ends_at: '2026-01-02T00:00:00.000Z' },
      // Dropped: window ends before it starts.
      { slug: 'backwards', starts_at: '2026-05-02T00:00:00.000Z', ends_at: '2026-05-01T00:00:00.000Z' },
    ]);

    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      slug: 'diwali', // trimmed + lowercased so it matches the native asset folder
      label: 'Diwali',
      icon_url: 'https://cdn/diwali.png',
      is_active: true,
      sort_order: 0,
    });

    // Readable from the public branding query the apps use.
    const branding = await settingsService.getBranding();
    expect(branding.occasional_icons).toEqual(saved);

    // Replacing with an empty list clears them.
    expect(await settingsService.updateOccasionalIcons([])).toEqual([]);
  });

  it('binds a fallback-icon name, defaulting when the admin sets none', async () => {
    const saved = await settingsService.updateOccasionalIcons([
      {
        slug: 'holi',
        starts_at: '2027-03-01T00:00:00.000Z',
        ends_at: '2027-03-05T00:00:00.000Z',
        fallback_icon: '  All-Vibe ',
      },
      {
        slug: 'unbound',
        starts_at: '2027-04-01T00:00:00.000Z',
        ends_at: '2027-04-05T00:00:00.000Z',
      },
    ]);

    // Stored normalised; the canonical NAME list is the client package's, so an
    // unrecognised value is kept here and resolved by the app, not rejected.
    expect(saved[0].fallback_icon).toBe('all-vibe');
    expect(saved[1].fallback_icon).toBe('occasion');
  });

  it('updates the timezone and re-aligns the reopen-window day boundary', async () => {
    const updated = await settingsService.updateAppSettings({ time_zone: 'America/New_York' });
    expect(updated.time_zone).toBe('America/New_York');
    expect(getReopenWindowZone()).toBe('America/New_York');

    const pub = await settingsService.getPublicAppSettings();
    expect(pub.time_zone).toBe('America/New_York');
  });

  it('refreshes the cached reopen-window zone from the persisted setting on boot', async () => {
    await settingsService.updateAppSettings({ time_zone: 'Europe/London' });
    setReopenWindowZone(DEFAULT_REOPEN_ZONE); // simulate a fresh process
    await settingsService.refreshDerivedCaches();
    expect(getReopenWindowZone()).toBe('Europe/London');
  });

  it('runs the full feature-flag lifecycle', async () => {
    const created = await settingsService.createFlag({ key: 'New_Flag', name: 'New Flag', enabled: false });
    expect(created!.key).toBe('new_flag');

    await expect(settingsService.createFlag({ key: 'new_flag', name: 'dup' })).rejects.toThrow(/exists/i);

    expect((await settingsService.getFlag('new_flag'))?.name).toBe('New Flag');

    const enabled = await settingsService.setFlagEnabled(created!.id, true);
    expect(enabled!.enabled).toBe(true);

    const renamed = await settingsService.updateFlag(created!.id, { name: 'Renamed' });
    expect(renamed!.name).toBe('Renamed');

    expect(await settingsService.deleteFlag(created!.id)).toBe(true);
  });

  it('protects system flags from deletion', async () => {
    await settingsService.seedDefaults();
    const sys = await FeatureFlagModel.findOne({ is_system: true });
    await expect(settingsService.deleteFlag(String(sys!._id))).rejects.toThrow(/system flag cannot be deleted/i);
  });

  it('reads and updates branding', async () => {
    const branding = await settingsService.getBranding();
    expect(branding.app_name).toBe('Duncit');
    // Home vibe tabber defaults to only-categories-with-pods.
    expect(branding.home_show_all_vibe_categories).toBe(false);

    const updated = await settingsService.updateBranding({ support_phone: '+911234567890' });
    expect(updated.support_phone).toBe('+911234567890');

    // The show-all-categories toggle round-trips as a boolean.
    const toggled = await settingsService.updateBranding({ home_show_all_vibe_categories: true });
    expect(toggled.home_show_all_vibe_categories).toBe(true);
    expect((await settingsService.getBranding()).home_show_all_vibe_categories).toBe(true);
  });

  it('normalises and clears the "All" tab icon layout', async () => {
    // Default: no layout.
    expect((await settingsService.getBranding()).home_all_vibe_icon_layout).toBeNull();

    // Valid position kept; size clamped (>200 → 200, <1 → 1).
    const set = await settingsService.updateBranding({
      home_all_vibe_icon_layout: { position: 'LEFT', width: 300, height: -5 },
    });
    expect(set.home_all_vibe_icon_layout).toEqual({ position: 'LEFT', width: 200, height: 1 });

    // Invalid position → TOP; 0 size → default 40.
    const fixed = await settingsService.updateBranding({
      home_all_vibe_icon_layout: { position: 'DIAGONAL', width: 0, height: 40 },
    });
    expect(fixed.home_all_vibe_icon_layout).toEqual({ position: 'TOP', width: 40, height: 40 });

    // null clears it.
    const cleared = await settingsService.updateBranding({ home_all_vibe_icon_layout: null });
    expect(cleared.home_all_vibe_icon_layout).toBeNull();
  });

  it('replaces and reads back the pod shop slider media (backfilling order + video type)', async () => {
    const initial = await settingsService.getBranding();
    expect(initial.pod_shop_slider).toEqual([]);

    const saved = await settingsService.updatePodShopSlider([
      {
        url: 'https://cdn/a.jpg',
        type: 'IMAGE',
        order: 0,
        heading: '  Gear Up  ', // trimmed
        subheading: 'Top picks',
        cta_label: 'Shop Now',
        cta_url: '/shop',
      },
      { url: 'https://cdn/b.mp4', type: 'VIDEO' }, // order backfilled, copy fields default to ''
    ]);
    expect(saved).toEqual([
      {
        url: 'https://cdn/a.jpg',
        type: 'IMAGE',
        order: 0,
        heading: 'Gear Up',
        subheading: 'Top picks',
        cta_label: 'Shop Now',
        cta_url: '/shop',
      },
      {
        url: 'https://cdn/b.mp4',
        type: 'VIDEO',
        order: 1,
        heading: '',
        subheading: '',
        cta_label: '',
        cta_url: '',
      },
    ]);

    // Persisted onto the public branding read the buyer apps consume.
    const branding = await settingsService.getBranding();
    expect(branding.pod_shop_slider).toEqual(saved);
  });

  it('lets a slider-write admin replace the slider through the mutation resolver', async () => {
    const result = await (settingsResolvers.Mutation as any).updatePodShopSlider(
      {},
      { input: [{ url: 'https://cdn/x.jpg', type: 'IMAGE', order: 0 }] },
      makeContext({ roles: ['SUPER_ADMIN'] })
    );
    expect(result).toEqual([
      {
        url: 'https://cdn/x.jpg',
        type: 'IMAGE',
        order: 0,
        heading: '',
        subheading: '',
        cta_label: '',
        cta_url: '',
      },
    ]);
  });

  it('serves app version info and syncs the latest version from APP_VERSION', async () => {
    // Store URL falls back to the default Play Store URL when unset.
    const before = await settingsService.getAppVersionInfo();
    expect(before.latest_version).toBe('');
    expect(before.android_store_url).toContain('play.google.com');

    // applyEnvVersion upserts the DB latest version from the env (deploy path).
    const original = process.env.APP_VERSION;
    process.env.APP_VERSION = '2.4.1';
    await settingsService.applyEnvVersion();
    const after = await settingsService.getAppVersionInfo();
    expect(after.latest_version).toBe('2.4.1');

    // Empty env is a no-op (keeps the existing value).
    process.env.APP_VERSION = '';
    await settingsService.applyEnvVersion();
    expect((await settingsService.getAppVersionInfo()).latest_version).toBe('2.4.1');

    // An explicit admin-set store URL overrides the default.
    await settingsService.updateBranding({ android_app_url: 'https://play.google.com/store/apps/details?id=x' });
    expect((await settingsService.getAppVersionInfo()).android_store_url).toBe(
      'https://play.google.com/store/apps/details?id=x'
    );
    process.env.APP_VERSION = original;
  });

  it('exposes public client config from the active default env entries (Tech portal)', async () => {
    await EnvEntryModel.create({
      name: 'web',
      category: 'GOOGLE_OAUTH',
      is_active: true,
      is_default: true,
      config: { client_id: 'web-client.apps.googleusercontent.com', client_secret: 'x' },
    });
    await EnvEntryModel.create({
      name: 'maps',
      category: 'GOOGLE_MAPS',
      is_active: true,
      is_default: true,
      config: { maps_api_key: 'maps-key-123' },
    });
    const cfg = await settingsService.getPublicClientConfig();
    expect(cfg.google_client_id).toBe('web-client.apps.googleusercontent.com');
    expect(cfg.google_maps_api_key).toBe('maps-key-123');
  });

  it('exposes the Sign in with Apple Team ID, trimmed, for mWeb’s apple-app-site-association', async () => {
    await EnvEntryModel.create({
      name: 'apple',
      category: 'APPLE_SIGNIN',
      is_active: true,
      is_default: true,
      config: { team_id: ' A1B2C3D4E5 ', bundle_id: 'com.duncit.mobile' },
    });
    const cfg = await settingsService.getPublicClientConfig();
    expect(cfg.apple_team_id).toBe('A1B2C3D4E5');
    expect(cfg.apple_bundle_id).toBe('com.duncit.mobile');
  });

  it('names the CRM demo server without its trailing slash, and nothing when there is none', async () => {
    expect((await settingsService.getPublicClientConfig()).crm_demo_server_url).toBe('');
    await EnvEntryModel.create({
      name: 'asc',
      category: 'APP_STORE_CONNECT',
      is_active: true,
      is_default: true,
      config: { crm_demo_server_url: ' https://review.server.duncit.com/ ' },
    });
    expect((await settingsService.getPublicClientConfig()).crm_demo_server_url).toBe('https://review.server.duncit.com');
  });

  it('hands the Android builds the Firebase client file saved under Mobile push, and blank until then', async () => {
    expect((await settingsService.getPublicClientConfig()).firebase_google_services_json).toBe('');
    const file = { project_info: { project_id: 'duncit-app' }, client: [], configuration_version: '1' };
    await EnvEntryModel.create({
      name: 'push',
      category: 'MOBILE_PUSH',
      is_active: true,
      is_default: true,
      config: { android_google_services_json: JSON.stringify(file) },
    });
    const cfg = await settingsService.getPublicClientConfig();
    expect(JSON.parse(cfg.firebase_google_services_json)).toEqual(file);
  });

  it('names this environment’s Partner app origin without a trailing slash', async () => {
    const cfg = await settingsService.getPublicClientConfig();
    expect(cfg.partners_url).toMatch(/^https?:\/\/[^/]+$/);
    expect(cfg.partners_url.endsWith('/')).toBe(false);
  });

  it('exposes the App Links fingerprints and the Remotion licence, trimmed, and blanks when unset', async () => {
    const empty = await settingsService.getPublicClientConfig();
    expect(empty.android_app_links_sha256).toBe('');
    expect(empty.remotion_license_key).toBe('');

    const fingerprint = Array.from({ length: 32 }, () => 'AB').join(':');
    await EnvEntryModel.create({
      name: 'play',
      category: 'GOOGLE_PLAY',
      is_active: true,
      is_default: true,
      config: { package_name: 'com.duncit.mobile', app_links_sha256: ` ${fingerprint} ` },
    });
    await EnvEntryModel.create({
      name: 'remotion',
      category: 'REMOTION',
      is_active: true,
      is_default: true,
      config: { license_key: ' rem-licence-1 ' },
    });
    const cfg = await settingsService.getPublicClientConfig();
    expect(cfg.android_app_links_sha256).toBe(fingerprint);
    expect(cfg.remotion_license_key).toBe('rem-licence-1');
  });

  it('seeds default flags idempotently and exposes public flags', async () => {
    await settingsService.seedDefaults();
    await settingsService.seedDefaults();
    const flags = await settingsService.listPublicFlags();
    expect(flags.length).toBeGreaterThanOrEqual(6);
    expect(flags.every((f) => typeof f.enabled === 'boolean')).toBe(true);
    // The native force-update screen is gated on this flag, so it ships ON —
    // adding the toggle must not silently stop enforcing updates.
    expect(flags.find((f) => f.key === 'force_app_update')?.enabled).toBe(true);
  });

  it('seeds the soft Update App card flag OFF, as a system flag an operator turns on', async () => {
    await settingsService.seedDefaults();
    const flag = await FeatureFlagModel.findOne({ key: 'small_update_app_section' });
    expect(flag?.enabled).toBe(false);
    expect(flag?.is_system).toBe(true);
    await expect(settingsService.deleteFlag(String(flag?._id))).rejects.toThrow(/system flag cannot be deleted/i);

    // Turned on by Tech, it stays on across the next boot's seed.
    await settingsService.setFlagEnabled(String(flag?._id), true);
    await settingsService.seedDefaults();
    expect((await settingsService.getFlag('small_update_app_section'))?.enabled).toBe(true);
    expect(await FeatureFlagModel.countDocuments({ key: 'small_update_app_section' })).toBe(1);
  });

  it('leaves an operator-disabled force_app_update alone on the next boot', async () => {
    await settingsService.seedDefaults();
    const flag = await settingsService.getFlag('force_app_update');
    await settingsService.setFlagEnabled(flag!.id, false);
    // $setOnInsert only — re-seeding must never revive a flag Tech turned off.
    await settingsService.seedDefaults();
    expect((await settingsService.getFlag('force_app_update'))?.enabled).toBe(false);
  });

  it('serves the featureFlagsTable page with search, filters, sort and paging', async () => {
    await settingsService.seedDefaults();
    await settingsService.createFlag({
      key: 'zz_custom',
      name: 'ZZ Custom',
      description: 'a bespoke toggle',
      enabled: true,
    });

    // Default sort matches listFlags (key asc) and the envelope reports clamps.
    // The seeded flags outgrow one page, so page 1 is listFlags' first 25.
    const all = await settingsService.flagsTable();
    const listed = (await settingsService.listFlags()).map((f) => f!.key);
    expect(all.total).toBe(listed.length);
    expect(all.rows.map((f) => f!.key)).toEqual(listed.slice(0, 25));
    expect(listed[listed.length - 1]).toBe('zz_custom');
    expect(all.page).toBe(1);
    expect(all.page_size).toBe(25);

    // Search spans key, name and description.
    const byKey = await settingsService.flagsTable({ search: 'zz_' });
    expect(byKey.rows.map((f) => f!.key)).toEqual(['zz_custom']);
    const byDescription = await settingsService.flagsTable({ search: 'bespoke' });
    expect(byDescription.rows.map((f) => f!.key)).toEqual(['zz_custom']);

    // Boolean filters narrow.
    const custom = await settingsService.flagsTable({
      filters: [{ field: 'is_system', op: 'is_false' }],
    });
    expect(custom.rows.map((f) => f!.key)).toEqual(['zz_custom']);
    const enabled = await settingsService.flagsTable({
      filters: [{ field: 'enabled', op: 'is_true' }],
    });
    expect(enabled.rows.every((f) => f!.enabled)).toBe(true);
    // The seeded flags (one per Studio option) fill more than a page, so find the custom one by search.
    const enabledCustom = await settingsService.flagsTable({
      search: 'zz_',
      filters: [{ field: 'enabled', op: 'is_true' }],
    });
    expect(enabledCustom.rows.map((f) => f!.key)).toEqual(['zz_custom']);
    const disabledCustom = await settingsService.flagsTable({
      search: 'zz_',
      filters: [{ field: 'enabled', op: 'is_false' }],
    });
    expect(disabledCustom.rows).toEqual([]);

    // Allowlisted sort, descending.
    const desc = await settingsService.flagsTable({ sort_by: 'key', sort_dir: 'desc' });
    expect(desc.rows[0]!.key).toBe('zz_custom');

    // Paging keeps total and reports the clamped page/page_size back.
    const page2 = await settingsService.flagsTable({ page: 2, page_size: 2 });
    expect(page2.rows).toHaveLength(2);
    expect(page2.total).toBe(all.total);
    expect(page2.page).toBe(2);
    expect(page2.page_size).toBe(2);
  });
});
