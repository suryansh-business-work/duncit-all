import { GraphQLError } from 'graphql';
import { Schema, model } from 'mongoose';
import { z } from 'zod';
import { logs } from '@observability/log';
import { OnboardingIntroModel } from '@modules/survey/onboardingIntro.model';
import {
  BRAND_SOCIAL_LIMITS,
  BRAND_SOCIAL_PLATFORMS,
  brandSocialIssueMessage,
  brandSocialUrlIssue,
  type BrandSocialPlatform,
} from './social.profileLinks.rules';

/**
 * Marketing → Social Accounts → Profile Links: Duncit's own profile on each
 * network, switched on or off, with its link and the words shown on hover.
 *
 * The one place these live. The websites' footers and structured data, the
 * onboarding survey pages, the mWeb and app settings screens and the portal
 * chrome all read `brandSocialLinks`; Onboarding Intro's older
 * `social_handles` is answered from here too, so nothing is set twice.
 */

export interface BrandSocialLinkRow {
  platform: BrandSocialPlatform;
  enabled: boolean;
  url: string;
  tooltip: string;
}

export interface BrandSocialPublicLink {
  platform: BrandSocialPlatform;
  url: string;
  tooltip: string;
}

export interface BrandSocialLinkSettings {
  links: BrandSocialLinkRow[];
  updated_at: string | null;
}

const KEY = 'default';

const linkSchema = new Schema(
  {
    platform: { type: String, enum: BRAND_SOCIAL_PLATFORMS, required: true },
    enabled: { type: Boolean, default: false },
    url: { type: String, default: '' },
    tooltip: { type: String, default: '' },
  },
  { _id: false }
);

const settingsSchema = new Schema(
  {
    key: { type: String, default: KEY, unique: true },
    links: { type: [linkSchema], default: undefined },
    updated_by: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const BrandSocialLinksModel = model('BrandSocialLinks', settingsSchema);

interface StoredDoc {
  links?: Partial<BrandSocialLinkRow>[] | null;
  updated_at?: Date | null;
}

/**
 * The profiles the four websites showed before this setting existed, when they
 * were written into @duncit/brand. Used ONCE, to fill the setting the first
 * time it is read, so switching the sites over to it changes nothing a visitor
 * sees; from then on Marketing owns every link.
 */
const WEBSITE_PROFILES_BEFORE_SETTING: Partial<Record<BrandSocialPlatform, string>> = {
  INSTAGRAM: 'https://www.instagram.com/duncit_app/',
  LINKEDIN: 'https://linkedin.com/company/duncit',
  FACEBOOK: 'https://facebook.com/duncitapp',
};

/** Onboarding Intro's links, which an Onboarding Admin may already have set. */
const ONBOARDING_HANDLE_FIELDS: Partial<Record<BrandSocialPlatform, 'x_url' | 'instagram_url' | 'youtube_url' | 'facebook_url'>> = {
  X: 'x_url',
  INSTAGRAM: 'instagram_url',
  YOUTUBE: 'youtube_url',
  FACEBOOK: 'facebook_url',
};

/**
 * The first rows: what an Onboarding Admin set, else what the websites showed,
 * each switched on only if it is a link the rules accept.
 */
async function firstRows(): Promise<BrandSocialLinkRow[]> {
  const intro = await OnboardingIntroModel.findOne({ singleton_key: 'onboarding_intro' }).lean();
  const handles = (intro?.social_handles ?? {}) as Partial<Record<string, string | null>>;
  return BRAND_SOCIAL_PLATFORMS.map((platform) => {
    const field = ONBOARDING_HANDLE_FIELDS[platform];
    const fromOnboarding = field ? (handles[field] ?? '').trim() : '';
    const url = fromOnboarding || WEBSITE_PROFILES_BEFORE_SETTING[platform] || '';
    const valid = url !== '' && brandSocialUrlIssue(platform, url, true) === null;
    return { platform, enabled: valid, url: valid ? url : '', tooltip: '' };
  });
}

/** The stored document, filled with the first rows the first time anything asks. */
async function storedDoc(): Promise<StoredDoc> {
  const existing = await BrandSocialLinksModel.findOne({ key: KEY }).lean<StoredDoc>();
  if (existing?.links) return existing;
  const rows = await firstRows();
  return BrandSocialLinksModel.findOneAndUpdate({ key: KEY }, { $setOnInsert: { key: KEY, links: rows } }, { upsert: true, new: true })
    .orFail()
    .lean<StoredDoc>();
}

/** Every network in display order; one never saved (or added since) is off and blank. */
function rowsOf(stored: readonly Partial<BrandSocialLinkRow>[]): BrandSocialLinkRow[] {
  return BRAND_SOCIAL_PLATFORMS.map((platform) => {
    const row = stored.find((link) => link.platform === platform);
    const url = row?.url ?? '';
    return { platform, enabled: Boolean(row?.enabled) && url !== '', url, tooltip: row?.tooltip ?? '' };
  });
}

const settingsOf = (doc: StoredDoc): BrandSocialLinkSettings => ({
  links: rowsOf(doc.links ?? []),
  updated_at: doc.updated_at ? doc.updated_at.toISOString() : null,
});

export async function loadBrandSocialLinkSettings(): Promise<BrandSocialLinkSettings> {
  return settingsOf(await storedDoc());
}

/** What every website, app and portal draws: the networks switched on, with a link that is still valid. */
export async function publicBrandSocialLinks(): Promise<BrandSocialPublicLink[]> {
  const { links } = await loadBrandSocialLinkSettings();
  return links
    .filter((row) => row.enabled && brandSocialUrlIssue(row.platform, row.url, true) === null)
    .map(({ platform, url, tooltip }) => ({ platform, url, tooltip }));
}

const rowInput = z
  .object({
    platform: z.enum(BRAND_SOCIAL_PLATFORMS),
    enabled: z.boolean(),
    url: z.string().trim(),
    tooltip: z
      .string()
      .trim()
      .max(BRAND_SOCIAL_LIMITS.tooltip, `keep the hover text within ${BRAND_SOCIAL_LIMITS.tooltip} characters`)
      .nullish()
      .transform((value) => value ?? ''),
  })
  .strict();

const saveInput = z
  .array(rowInput)
  .max(BRAND_SOCIAL_PLATFORMS.length)
  .refine((rows) => new Set(rows.map((row) => row.platform)).size === rows.length, 'give each network once');

function badInput(message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
}

/**
 * Save the rows given; a network left out keeps what it had, so two people on
 * two networks do not undo each other.
 */
export async function saveBrandSocialLinks(input: unknown, userId: string): Promise<BrandSocialLinkSettings> {
  const parsed = saveInput.safeParse(input);
  if (!parsed.success) {
    const [issue] = parsed.error.issues;
    badInput(`${issue.path.join('.') || 'links'}: ${issue.message}`);
  }
  for (const row of parsed.data) {
    const issue = brandSocialUrlIssue(row.platform, row.url, row.enabled);
    if (issue) badInput(brandSocialIssueMessage(row.platform, issue));
  }
  const current = rowsOf((await storedDoc()).links ?? []);
  const given = new Map(parsed.data.map((row) => [row.platform, row]));
  const links = current.map((row) => given.get(row.platform) ?? row);
  const doc = await BrandSocialLinksModel.findOneAndUpdate({ key: KEY }, { $set: { links, updated_by: userId } }, { upsert: true, new: true })
    .orFail()
    .lean<StoredDoc>();
  logs.server.info('social.profileLinks', 'save', {
    by: userId,
    networks: [...given.keys()],
    on: links.filter((row) => row.enabled).map((row) => row.platform),
  });
  return settingsOf(doc);
}
