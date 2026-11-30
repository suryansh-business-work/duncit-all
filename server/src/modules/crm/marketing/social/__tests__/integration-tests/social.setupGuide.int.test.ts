/**
 * socialSetupGuide: the facts a network's setup guide (and its Claude Cowork
 * prompt) is made of. What matters is that each one is the value Duncit really
 * uses — the scopes the consent screen asks for, the fields the entry form
 * shows, the addresses the app answers on — and that no stored key is in it.
 */
import { makeContext } from '@test/harness';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { CATEGORY_FIELDS } from '@modules/platform/envEntry/envEntry.fields';
import { BrandingModel } from '@modules/platform/settings/settings.model';
import { getUrlConfigs } from '@config/url-configs';
import { CONNECTORS } from '../../providers';
import { META_LOGIN_SCOPES } from '../../providers/meta.login';
import { APP_FIELDS, socialRedirectUri, socialWebhookUrl } from '../../social.credentials';
import { socialResolvers } from '../../social.resolver';
import type { SocialSetupGuide } from '../../social.setupGuide';
import { DM_PERMISSION } from '../../social.window';
import { SOCIAL_PROVIDERS, type SocialProvider } from '../../social.types';

// The first case pays for loading every model.
jest.setTimeout(60_000);

/** Async, so a refusal the role check throws at once still arrives as a rejection. */
const guide = async (provider: SocialProvider, roles: string[] | null = ['MARKETING_MANAGER']): Promise<SocialSetupGuide> =>
  socialResolvers.Query.socialSetupGuide({}, { provider }, makeContext(roles ? { roles } : null));

const CREDS = { clientId: 'id', clientSecret: 'shh', redirectUri: 'https://api/cb', version: 'v23.0' };

/** The scopes a network's consent screen is really asked for. */
const askedFor = (provider: SocialProvider): string[] => {
  const url = new URL(CONNECTORS[provider].authorizeUrl({ creds: CREDS, state: 's', challenge: 'c' }));
  return (url.searchParams.get('scope') ?? '').split(/[ ,]/).filter(Boolean);
};

describe('socialSetupGuide', () => {
  it.each(SOCIAL_PROVIDERS)('%s names every permission its consent screen asks for, its own form fields and the registered callback', async (provider) => {
    const found = await guide(provider);
    const { category, id, secret } = APP_FIELDS[provider];
    expect(found).toMatchObject({ provider, category, callback_url: await socialRedirectUri() });
    expect(askedFor(provider).length).toBeGreaterThan(0);
    expect(found.permissions).toEqual(expect.arrayContaining(askedFor(provider)));
    expect(found.fields.map((field) => field.label)).toEqual(CATEGORY_FIELDS[category].map((field) => field.label));
    // Connect needs exactly the id and the secret.
    const required = CATEGORY_FIELDS[category].filter((field) => field.name === id || field.name === secret).map((field) => field.label);
    expect(found.fields.filter((field) => field.required).map((field) => field.label)).toEqual(required);
    expect(required).toHaveLength(2);
    expect(found.fields.some((field) => field.secret)).toBe(true);
    expect(found.console_url).toMatch(/^https:\/\//);
    expect(found.docs_url).toMatch(/^https:\/\//);
  });

  it('adds to Meta’s list what direct messages, the Page webhook and a video’s figures need on the Login configuration', async () => {
    const { permissions } = await guide('FACEBOOK');
    expect(permissions).toEqual([...META_LOGIN_SCOPES, 'pages_messaging', 'pages_manage_metadata', 'pages_manage_engagement']);
    expect(permissions).toEqual(expect.arrayContaining([DM_PERMISSION.INSTAGRAM, DM_PERMISSION.FACEBOOK]));
    expect((await guide('INSTAGRAM')).permissions).toEqual(permissions);
  });

  it('asks for what the networks’ own figures need', async () => {
    const of = async (provider: SocialProvider) => (await guide(provider)).permissions;
    expect(await of('INSTAGRAM')).toEqual(expect.arrayContaining(['instagram_manage_insights', 'read_insights']));
    expect(await of('THREADS')).toContain('threads_manage_insights');
    expect(await of('YOUTUBE')).toContain('https://www.googleapis.com/auth/yt-analytics.readonly');
    expect(await of('LINKEDIN')).toContain('rw_organization_admin');
    expect(await of('X')).toContain('tweet.read');
  });

  it('gives the webhook only to the networks that have one', async () => {
    for (const provider of ['INSTAGRAM', 'FACEBOOK'] as const) {
      const { webhook } = await guide(provider);
      expect(webhook?.callback_url).toBe(await socialWebhookUrl());
      expect(webhook?.objects.map((row) => row.object)).toEqual(['instagram', 'page']);
      expect(webhook?.objects[1].fields).toContain('messages');
    }
    for (const provider of ['THREADS', 'YOUTUBE', 'LINKEDIN', 'X'] as const) expect((await guide(provider)).webhook).toBeNull();
  });

  it('uses the legal links Branding holds and the configured website', async () => {
    await BrandingModel.create({ singleton_key: 'branding', privacy_url: 'https://duncit.test/privacy', terms_url: 'https://duncit.test/terms' });
    expect(await guide('X')).toMatchObject({
      privacy_url: 'https://duncit.test/privacy',
      terms_url: 'https://duncit.test/terms',
      website_url: (await getUrlConfigs()).websiteUrl,
    });
  });

  it('never carries a stored key', async () => {
    await EnvEntryModel.create({
      category: 'SOCIAL_THREADS',
      name: 'Threads',
      is_default: true,
      is_active: true,
      config: { app_id: 'stored-app-id', app_secret: 'stored-app-secret' },
    });
    expect(JSON.stringify(await guide('THREADS'))).not.toContain('stored-app');
  });

  it.each([
    ['SUPER_ADMIN', true],
    ['CITY_ADMIN', true],
    ['MARKETING_MANAGER', true],
    ['MARKETING_EDITOR', false],
    ['CRM_MANAGER', false],
  ])('%s may read it: %s', async (role, allowed) => {
    const asked = guide('THREADS', [role]);
    if (allowed) await expect(asked).resolves.toMatchObject({ provider: 'THREADS' });
    else await expect(asked).rejects.toThrow('Access Denied');
  });

  it('refuses someone who is not signed in', async () => {
    await expect(guide('THREADS', null)).rejects.toThrow();
  });
});
