/**
 * The studio apps' package names and bundle IDs reach the Tech portal's
 * default Google Play and App Store Connect entries on boot, fill-only.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { MOBILE_APPS } from '../../appRegistry';
import { STUDIO_STORE_IDS, fillStudioIdentifiers } from '../../studioIdentifiers.seed';

const PLAY_KEYS = ['VENUE', 'HOST', 'CLUB', 'BRAND', 'GIG'].map((app) => `GOOGLE_PLAY_${app}_PACKAGE_NAME`);
const IOS_KEYS = ['VENUE', 'HOST', 'CLUB', 'BRAND', 'GIG'].map((app) => `APP_STORE_CONNECT_${app}_BUNDLE_ID`);

const entry = (category: 'GOOGLE_PLAY' | 'APP_STORE_CONNECT', config: Record<string, unknown> | null, extra = {}) =>
  EnvEntryModel.create({ name: category, category, is_default: true, is_active: true, config, ...extra });

const configOf = async (category: string) => (await EnvEntryModel.findOne({ category, is_default: true }).lean())?.config as Record<string, unknown>;

describe('fillStudioIdentifiers', () => {
  it('keeps the same store ids the studio builds read from app/studio-app/variants.js', () => {
    const source = readFileSync(resolve(__dirname, '../../../../../../../app/studio-app/variants.js'), 'utf8');
    const fromVariants = Object.fromEntries([...source.matchAll(/app: '(\w+)',[^}]*?storeId: '([^']+)'/g)].map((m) => [m[1], m[2]]));
    const fromServer = Object.fromEntries(
      Object.values(MOBILE_APPS)
        .filter((definition) => definition.studio)
        .map((definition) => [definition.app, STUDIO_STORE_IDS[definition.studio as keyof typeof STUDIO_STORE_IDS]])
    );
    expect(Object.keys(fromVariants)).toHaveLength(5);
    expect(fromServer).toEqual(fromVariants);
  });

  it('fills every blank package name and bundle ID, and the release paths read them back', async () => {
    await entry('GOOGLE_PLAY', { package_name: 'com.duncit.mobile' });
    await entry('APP_STORE_CONNECT', { bundle_id: 'com.duncit.mobile', venue_bundle_id: '  ' });

    const result = await fillStudioIdentifiers();

    expect(result.filled.sort()).toEqual([...PLAY_KEYS, ...IOS_KEYS].sort());
    expect(result).toMatchObject({ kept: [], taken: [], noEntry: [] });
    expect(await getRuntimeEnvValue('GOOGLE_PLAY_HOST_PACKAGE_NAME')).toBe('com.duncit.hoststudio');
    expect(await getRuntimeEnvValue('APP_STORE_CONNECT_VENUE_BUNDLE_ID')).toBe('com.duncit.venuestudio');
    expect(await getRuntimeEnvValue('APP_STORE_CONNECT_GIG_BUNDLE_ID')).toBe('com.duncit.gigjobs');
    // The member app's own identifiers are untouched.
    expect(await configOf('GOOGLE_PLAY')).toMatchObject({ package_name: 'com.duncit.mobile' });
    expect(await configOf('APP_STORE_CONNECT')).toMatchObject({ bundle_id: 'com.duncit.mobile' });
  });

  it('never overwrites a value set in the Tech portal, and a second boot changes nothing', async () => {
    await entry('GOOGLE_PLAY', { host_package_name: 'com.example.host', club_package_name: null });
    await entry('APP_STORE_CONNECT', {});

    await fillStudioIdentifiers();
    const again = await fillStudioIdentifiers();

    expect(await getRuntimeEnvValue('GOOGLE_PLAY_HOST_PACKAGE_NAME')).toBe('com.example.host');
    expect(await getRuntimeEnvValue('GOOGLE_PLAY_CLUB_PACKAGE_NAME')).toBe('com.duncit.clubstudio');
    expect(again.filled).toEqual([]);
    expect(again.kept.sort()).toEqual([...PLAY_KEYS, ...IOS_KEYS].sort());
  });

  it('leaves an identifier another app already uses for a person to sort out', async () => {
    await entry('APP_STORE_CONNECT', { crm_bundle_id: 'com.duncit.brandstudio' });
    await entry('GOOGLE_PLAY', {});

    const result = await fillStudioIdentifiers();

    expect(result.taken).toEqual(['APP_STORE_CONNECT_BRAND_BUNDLE_ID']);
    expect(await getRuntimeEnvValue('APP_STORE_CONNECT_BRAND_BUNDLE_ID')).toBe('');
    expect(await getRuntimeEnvValue('GOOGLE_PLAY_BRAND_PACKAGE_NAME')).toBe('com.duncit.brandstudio');
  });

  it('writes nothing where there is no active default entry', async () => {
    await entry('GOOGLE_PLAY', {}, { is_active: false });
    await entry('APP_STORE_CONNECT', {}, { is_default: false });

    const result = await fillStudioIdentifiers();

    expect(result.noEntry.sort()).toEqual([...PLAY_KEYS, ...IOS_KEYS].sort());
    expect((await configOf('GOOGLE_PLAY'))?.venue_package_name).toBeUndefined();
    expect((await configOf('APP_STORE_CONNECT'))?.venue_bundle_id).toBeUndefined();
  });

  it('fills an entry that has no config at all', async () => {
    const play = await entry('GOOGLE_PLAY', {});
    await EnvEntryModel.collection.updateOne({ _id: play._id }, { $unset: { config: 1 } });

    const result = await fillStudioIdentifiers();

    expect(result.filled).toEqual(PLAY_KEYS);
    expect(await getRuntimeEnvValue('GOOGLE_PLAY_VENUE_PACKAGE_NAME')).toBe('com.duncit.venuestudio');
  });

  it('counts a value typed in between the read and the write as kept', async () => {
    await entry('GOOGLE_PLAY', {});
    await entry('APP_STORE_CONNECT', {});
    const update = jest.spyOn(EnvEntryModel, 'updateOne').mockResolvedValueOnce({ modifiedCount: 0 } as never);

    const result = await fillStudioIdentifiers();

    expect(result.kept).toEqual(['GOOGLE_PLAY_VENUE_PACKAGE_NAME']);
    expect(result.filled).toHaveLength(9);
    update.mockRestore();
  });
});
