/**
 * Settings > Environment Variables, Credentials and Signing, against the REAL
 * environment store and registry. Nothing is mocked on purpose: both apps read
 * a section with fields that have no env key (Duncit: GOOGLE_OAUTH, Duncit CRM:
 * EMAIL), and reading one by a missing key crashed all three pages.
 */
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { CATEGORY_FIELDS } from '@modules/platform/envEntry/envEntry.fields';
import { mobileAppConfig } from '../../mobileApp.config';

const entry = (category: string, config: Record<string, unknown>) =>
  EnvEntryModel.create({ name: `${category} main`, category, config, is_default: true, is_active: true });

const itemsOf = async (app: 'DUNCIT' | 'CRM') => new Map((await mobileAppConfig(app)).map((item) => [item.key, item]));

describe('mobileAppConfig against the real environment store', () => {
  it('reads sections that do hold fields with no env key', () => {
    expect(CATEGORY_FIELDS.GOOGLE_OAUTH.some((field) => !field.envKey)).toBe(true);
    expect(CATEGORY_FIELDS.EMAIL.some((field) => !field.envKey)).toBe(true);
  });

  it.each(['DUNCIT', 'CRM'] as const)('answers for %s with nothing configured, instead of crashing', async (app) => {
    const items = await mobileAppConfig(app);
    expect(items.filter((item) => item.kind === 'RUNTIME').every((item) => item.configured === false)).toBe(true);
    expect(items.filter((item) => item.kind === 'STORE_CREDENTIAL').every((item) => item.configured === false)).toBe(true);
    expect(items.filter((item) => item.kind === 'CODE_SIGNING')).toHaveLength(4);
    expect(items.every((item) => item.key && item.label && item.description)).toBe(true);
  });

  it('reports a section as configured from the values the app reads', async () => {
    await entry('EMAIL', { host: 'smtp.example.com' });
    await entry('GOOGLE_OAUTH', { client_id: 'web.apps.example' });
    expect((await itemsOf('CRM')).get('EMAIL')).toMatchObject({ kind: 'RUNTIME', configured: true, section: 'EMAIL' });
    expect((await itemsOf('DUNCIT')).get('GOOGLE_OAUTH')).toMatchObject({ kind: 'RUNTIME', configured: true, section: 'GOOGLE_OAUTH' });
  });

  it('does not call a section configured because of a field the app never reads', async () => {
    await entry('EMAIL', { from_name: 'Duncit', reply_to: 'help@example.com', secure: true });
    await entry('GOOGLE_OAUTH', { android_package: 'com.duncit.mobile' });
    expect((await itemsOf('CRM')).get('EMAIL')?.configured).toBe(false);
    expect((await itemsOf('DUNCIT')).get('GOOGLE_OAUTH')?.configured).toBe(false);
  });

  it('gives each app its own store credentials, by name', async () => {
    await entry('GOOGLE_PLAY', { crm_package_name: 'com.duncit.crm', package_name: 'com.duncit.mobile' });
    const crm = await itemsOf('CRM');
    const member = await itemsOf('DUNCIT');
    expect(crm.get('GOOGLE_PLAY_CRM_PACKAGE_NAME')).toMatchObject({ kind: 'STORE_CREDENTIAL', platform: 'ANDROID', configured: true });
    expect(crm.has('GOOGLE_PLAY_PACKAGE_NAME')).toBe(false);
    expect(member.get('GOOGLE_PLAY_PACKAGE_NAME')).toMatchObject({ kind: 'STORE_CREDENTIAL', platform: 'ANDROID', configured: true });
    expect(member.has('GOOGLE_PLAY_CRM_PACKAGE_NAME')).toBe(false);
  });
});
