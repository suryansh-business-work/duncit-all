jest.mock('@modules/platform/appBuild/aabInspect', () => ({ PAGE_ALIGN: 16384, inspectAab: jest.fn() }));
jest.mock('@modules/platform/appBuild/releaseGuards', () => ({ storedArtifactPath: jest.fn() }));
jest.mock('@modules/platform/appBuild/googlePlay.gateway', () => ({ readPlayCountries: jest.fn() }));
jest.mock('@modules/platform/appBuild/playRelease.service', () => ({ requirePlayConfig: jest.fn() }));

import { inspectAab, type AabReport } from '@modules/platform/appBuild/aabInspect';
import { storedArtifactPath } from '@modules/platform/appBuild/releaseGuards';
import { readPlayCountries } from '@modules/platform/appBuild/googlePlay.gateway';
import { requirePlayConfig } from '@modules/platform/appBuild/playRelease.service';
import { androidCountriesItem, androidDeclarationItems, readAabFacts } from '../../storeChecklist.android';

const build = { artifacts: [] } as never;
const NOW = new Date('2026-12-20T10:00:00Z');
const facts = (report: AabReport | null, why = ''): Parameters<typeof androidDeclarationItems>[2] =>
  (report ? { report, why: '' } : { report: null, why }) as never;
const clean: AabReport = { adId: false, libs: [{ name: 'base/lib/arm64-v8a/liba.so', align: 16384 }] };
const item = (items: { key: string }[], key: string) => items.find((i) => i.key === key);
const declared = (over = {}) => ({ content_rating_at: NOW, data_safety_at: NOW, ad_id: 'NONE' as const, ...over });

describe('readAabFacts', () => {
  beforeEach(() => jest.clearAllMocks());

  it('reads the stored bundle of the build', async () => {
    (storedArtifactPath as jest.Mock).mockResolvedValue('/builds/a.aab');
    (inspectAab as jest.Mock).mockResolvedValue(clean);
    await expect(readAabFacts(build)).resolves.toEqual({ report: clean, why: '' });
    expect(storedArtifactPath).toHaveBeenCalledWith(build, 'AAB', 'Google Play');
    expect(inspectAab).toHaveBeenCalledWith('/builds/a.aab');
  });

  it('says why there is nothing to read: no build, no stored file, an unreadable zip', async () => {
    await expect(readAabFacts(undefined)).resolves.toEqual({ report: null, why: 'There is no successful production build with a stored bundle yet.' });
    (storedArtifactPath as jest.Mock).mockRejectedValue(new Error('no AAB stored'));
    await expect(readAabFacts(build)).resolves.toEqual({ report: null, why: 'no AAB stored' });
    (storedArtifactPath as jest.Mock).mockResolvedValue('/builds/a.aab');
    (inspectAab as jest.Mock).mockRejectedValue('truncated');
    await expect(readAabFacts(build)).resolves.toEqual({ report: null, why: 'truncated' });
  });
});

describe('content rating and data safety', () => {
  it('pass when a person recorded them, with the date', () => {
    const items = androidDeclarationItems(declared(), false, facts(clean));
    expect(item(items, 'android_content_rating')).toEqual({ key: 'android_content_rating', status: 'PASS', detail: 'Marked done on 2026-12-20.' });
    expect(item(items, 'android_data_safety')?.status).toBe('PASS');
  });

  it('pass for an app already live on Google Play, which could not have gone out without them', () => {
    const items = androidDeclarationItems(declared({ content_rating_at: null, data_safety_at: null }), true, facts(clean));
    expect(item(items, 'android_content_rating')?.detail).toBe('The app is live on Google Play, so this was answered before.');
    expect(item(items, 'android_data_safety')?.status).toBe('PASS');
  });

  it('block for a new app until a person marks them done, with the console steps', () => {
    const items = androidDeclarationItems(declared({ content_rating_at: null, data_safety_at: null }), false, facts(clean));
    expect(item(items, 'android_content_rating')).toMatchObject({
      status: 'BLOCK',
      detail: 'The content rating has not been confirmed.',
      fix: expect.stringContaining('App content'),
    });
    expect(item(items, 'android_data_safety')).toMatchObject({ status: 'BLOCK', detail: 'The data safety form has not been confirmed.' });
  });
});

describe('Advertising ID against the manifest', () => {
  it('passes when the declaration and the bundle agree, either way round', () => {
    expect(item(androidDeclarationItems(declared({ ad_id: 'NONE' }), true, facts(clean)), 'android_ad_id')).toMatchObject({
      status: 'PASS',
      detail: 'Not declared, not requested.',
    });
    expect(item(androidDeclarationItems(declared({ ad_id: 'USES' }), true, facts({ ...clean, adId: true })), 'android_ad_id')).toMatchObject({
      status: 'PASS',
      detail: 'Declared and requested.',
    });
  });

  it('blocks a declaration that says Yes while the bundle does not ask for the permission', () => {
    const check = item(androidDeclarationItems(declared({ ad_id: 'USES' }), true, facts(clean)), 'android_ad_id');
    expect(check).toMatchObject({ status: 'BLOCK', detail: expect.stringContaining('does not request com.google.android.gms.permission.AD_ID') });
    expect(check?.fix).toContain('“No”');
  });

  it('blocks a bundle that asks for the permission while the declaration says No', () => {
    const check = item(androidDeclarationItems(declared({ ad_id: 'NONE' }), true, facts({ ...clean, adId: true })), 'android_ad_id');
    expect(check).toMatchObject({ status: 'BLOCK', detail: expect.stringContaining('requests com.google.android.gms.permission.AD_ID') });
    expect(check?.fix).toContain('“Yes”');
  });

  it('only warns when the answer was not recorded or the manifest could not be read', () => {
    expect(item(androidDeclarationItems(declared({ ad_id: 'UNSET' }), true, facts(clean)), 'android_ad_id')?.status).toBe('WARN');
    expect(item(androidDeclarationItems(declared(), true, facts(null, 'no AAB')), 'android_ad_id')).toMatchObject({ status: 'WARN' });
    expect(item(androidDeclarationItems(declared(), true, facts({ ...clean, adId: null })), 'android_ad_id')?.status).toBe('WARN');
  });
});

describe('16 KB page alignment', () => {
  it('passes when every native library is aligned', () => {
    expect(item(androidDeclarationItems(declared(), true, facts(clean)), 'android_16kb')).toEqual({
      key: 'android_16kb',
      status: 'PASS',
      detail: '1 native libraries checked.',
    });
  });

  it('blocks and names every library with a smaller alignment', () => {
    const report: AabReport = {
      adId: false,
      libs: [
        { name: 'base/lib/arm64-v8a/libgood.so', align: 65536 },
        { name: 'base/lib/arm64-v8a/libjsiudp.so', align: 4096 },
        { name: 'base/lib/arm64-v8a/libother.so', align: 4096 },
      ],
    };
    expect(item(androidDeclarationItems(declared(), true, facts(report)), 'android_16kb')).toMatchObject({
      status: 'BLOCK',
      detail: 'Not aligned to 16 KB: base/lib/arm64-v8a/libjsiudp.so, base/lib/arm64-v8a/libother.so.',
      fix: expect.stringContaining('16384'),
    });
  });

  it('warns about a library whose header could not be read, and about a bundle that could not be opened', () => {
    const report: AabReport = { adId: false, libs: [{ name: 'base/lib/arm64-v8a/libodd.so', align: null }] };
    expect(item(androidDeclarationItems(declared(), true, facts(report)), 'android_16kb')).toMatchObject({
      status: 'WARN',
      detail: 'Could not read the header of: base/lib/arm64-v8a/libodd.so.',
    });
    expect(item(androidDeclarationItems(declared(), true, facts(null, 'no AAB stored')), 'android_16kb')).toMatchObject({
      status: 'WARN',
      detail: 'Not checked: no AAB stored',
    });
  });
});

describe('where Google Play offers the app', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    (requirePlayConfig as jest.Mock).mockResolvedValue({ packageName: 'com.duncit.crm' });
  });

  it('passes when Play matches the saved Availability, in either direction', async () => {
    (readPlayCountries as jest.Mock).mockResolvedValue({ countries: ['IN'], restOfWorld: false });
    await expect(androidCountriesItem('CRM', 'INDIA')).resolves.toMatchObject({ key: 'android_countries', status: 'PASS', detail: 'Offered in India only.' });
    expect(requirePlayConfig).toHaveBeenCalledWith('CRM');
    (readPlayCountries as jest.Mock).mockResolvedValue({ countries: ['IN', 'US'], restOfWorld: false });
    await expect(androidCountriesItem('CRM', 'GLOBAL')).resolves.toMatchObject({ status: 'PASS', detail: 'Offered in more than one country.' });
    (readPlayCountries as jest.Mock).mockResolvedValue({ countries: [], restOfWorld: true });
    await expect(androidCountriesItem('CRM', 'GLOBAL')).resolves.toMatchObject({ status: 'PASS' });
  });

  it('warns, and says where to change it, when Play offers the app somewhere else', async () => {
    (readPlayCountries as jest.Mock).mockResolvedValue({ countries: ['IN', 'US'], restOfWorld: false });
    await expect(androidCountriesItem('CRM', 'INDIA')).resolves.toMatchObject({
      status: 'WARN',
      detail: 'Google Play offers the app in IN, US; Availability is India only.',
      fix: expect.stringContaining('Production → Countries/regions'),
    });
    (readPlayCountries as jest.Mock).mockResolvedValue({ countries: ['IN'], restOfWorld: false });
    await expect(androidCountriesItem('CRM', 'GLOBAL')).resolves.toMatchObject({ status: 'WARN', detail: 'Google Play offers the app in IN; Availability is Global.' });
    (readPlayCountries as jest.Mock).mockResolvedValue({ countries: [], restOfWorld: true });
    await expect(androidCountriesItem('CRM', 'INDIA')).resolves.toMatchObject({ detail: 'Google Play offers the app in every country; Availability is India only.' });
    (readPlayCountries as jest.Mock).mockResolvedValue({ countries: [], restOfWorld: false });
    await expect(androidCountriesItem('CRM', 'INDIA')).resolves.toMatchObject({ detail: 'Google Play offers the app in no country; Availability is India only.' });
  });

  it('warns that it could not be checked instead of failing the check', async () => {
    (requirePlayConfig as jest.Mock).mockRejectedValue(new Error('Google Play is not connected.'));
    await expect(androidCountriesItem('CRM', 'INDIA')).resolves.toMatchObject({ status: 'WARN', detail: 'Not checked: Google Play is not connected.' });
    (requirePlayConfig as jest.Mock).mockResolvedValue({});
    (readPlayCountries as jest.Mock).mockRejectedValue('HTTP 403');
    await expect(androidCountriesItem('CRM', 'INDIA')).resolves.toMatchObject({ detail: 'Not checked: HTTP 403' });
  });
});
