import { getUrlConfigs } from '@config/url-configs';
import { CATEGORY_API_DOCS, CATEGORY_DOCS, CATEGORY_FIELDS, CATEGORY_LABELS } from '@modules/platform/envEntry/envEntry.fields';
import { settingsService } from '@modules/platform/settings/settings.service';
import { LINKEDIN_SCOPES } from './providers/linkedin';
import { META_LOGIN_SCOPES } from './providers/meta.login';
import { APP_WEBHOOK_FIELDS, WEBHOOK_OBJECTS } from './providers/meta.webhooks';
import { THREADS_SCOPES } from './providers/threads';
import { X_SCOPES } from './providers/x';
import { YOUTUBE_SCOPES } from './providers/youtube';
import { APP_FIELDS, socialRedirectUri, socialWebhookUrl } from './social.credentials';
import type { SocialProvider } from './social.types';

/**
 * What a network's setup guide is filled in with: the addresses the app must
 * register, the permissions Duncit asks for and the fields of its entry form.
 * Read from the code and registry that use them, so the prompt a marketer hands
 * to Claude Cowork can never name a URL, scope or field Duncit no longer uses.
 * No stored key is read: a guide says what to fill in, never what is filled in.
 */

/** Messenger, the Page's webhook subscription and a Page video's figures need these beside the login's own list, on the Login configuration. */
const META_CONFIG_EXTRAS = ['pages_messaging', 'pages_manage_metadata', 'pages_manage_engagement'];
const META_PERMISSIONS = [...META_LOGIN_SCOPES, ...META_CONFIG_EXTRAS];

const PERMISSIONS: Readonly<Record<SocialProvider, readonly string[]>> = {
  INSTAGRAM: META_PERMISSIONS,
  FACEBOOK: META_PERMISSIONS,
  THREADS: THREADS_SCOPES,
  YOUTUBE: YOUTUBE_SCOPES,
  LINKEDIN: LINKEDIN_SCOPES,
  X: X_SCOPES,
};

/** The networks whose app also registers a webhook (DMs and comments). */
const WEBHOOK_PROVIDERS: ReadonlySet<SocialProvider> = new Set<SocialProvider>(['INSTAGRAM', 'FACEBOOK']);

export interface SocialSetupGuide {
  provider: SocialProvider;
  category: string;
  /** How the Integrations page names the entry: "Add Threads app". */
  app_label: string;
  console_url: string;
  docs_url: string | null;
  callback_url: string;
  permissions: readonly string[];
  fields: { label: string; required: boolean; secret: boolean }[];
  /** Null for a network with no webhook. */
  webhook: { callback_url: string; objects: { object: string; fields: readonly string[] }[] } | null;
  website_url: string;
  privacy_url: string;
  terms_url: string;
}

async function webhookOf(provider: SocialProvider): Promise<SocialSetupGuide['webhook']> {
  if (!WEBHOOK_PROVIDERS.has(provider)) return null;
  return {
    callback_url: await socialWebhookUrl(),
    objects: WEBHOOK_OBJECTS.map((object) => ({ object, fields: APP_WEBHOOK_FIELDS[object] })),
  };
}

export async function socialSetupGuide(provider: SocialProvider): Promise<SocialSetupGuide> {
  const { category, id, secret } = APP_FIELDS[provider];
  const [callbackUrl, webhook, urls, branding] = await Promise.all([
    socialRedirectUri(),
    webhookOf(provider),
    getUrlConfigs(),
    settingsService.getBranding(),
  ]);
  return {
    provider,
    category,
    app_label: CATEGORY_LABELS[category],
    console_url: CATEGORY_DOCS[category],
    docs_url: CATEGORY_API_DOCS[category] ?? null,
    callback_url: callbackUrl,
    permissions: PERMISSIONS[provider],
    // Connect needs the app's id and secret (credentialsFrom); the rest has a default or switches a feature on.
    fields: CATEGORY_FIELDS[category].map((field) => ({
      label: field.label,
      required: field.name === id || field.name === secret,
      secret: Boolean(field.secret),
    })),
    webhook,
    website_url: urls.websiteUrl,
    privacy_url: branding.privacy_url,
    terms_url: branding.terms_url,
  };
}
