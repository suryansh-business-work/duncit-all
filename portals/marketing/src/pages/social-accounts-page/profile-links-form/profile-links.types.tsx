import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import { brandSocialName, brandSocialTooltip } from '@duncit/app-settings';
import {
  BRAND_SOCIAL_HOSTS,
  BRAND_SOCIAL_LIMITS,
  BRAND_SOCIAL_PLATFORMS,
  brandSocialUrlIssue,
  type BrandSocialLinkSetting,
  type BrandSocialPlatform,
  type BrandSocialUrlIssue,
} from '@duncit/utils';

/** One network's row as the form edits it. */
export interface ProfileLinkRowValues {
  platform: BrandSocialPlatform;
  enabled: boolean;
  url: string;
  tooltip: string;
}

/** Every network, in display order, always all of them. */
export interface ProfileLinksFormValues {
  links: ProfileLinkRowValues[];
}

/** The saved rows as the form starts: one per network, a network the server did not send off and blank. */
export const profileLinksFormValues = (saved: readonly Partial<BrandSocialLinkSetting>[]): ProfileLinksFormValues => ({
  links: BRAND_SOCIAL_PLATFORMS.map((platform) => {
    const row = saved.find((link) => link.platform === platform);
    return { platform, enabled: Boolean(row?.enabled), url: row?.url ?? '', tooltip: row?.tooltip ?? '' };
  }),
});

/** What is sent: every row, trimmed. */
export const profileLinksInput = (values: ProfileLinksFormValues): ProfileLinkRowValues[] =>
  values.links.map((row) => ({ platform: row.platform, enabled: row.enabled, url: row.url.trim(), tooltip: row.tooltip.trim() }));

/** "instagram.com" / "x.com or twitter.com": the sites a network's link may be on. */
export const profileLinkSites = (platform: BrandSocialPlatform): string => BRAND_SOCIAL_HOSTS[platform].join(' / ');

/** The sentence for a refused link. Every key is literal, so the translation gate sees each one. */
export function profileLinkIssueText(t: Translate, platform: BrandSocialPlatform, issue: BrandSocialUrlIssue): string {
  const name = brandSocialName(t, platform);
  switch (issue) {
    case 'URL_REQUIRED':
      return t('marketing.profileLinks.urlRequired', { vars: { name } });
    case 'NOT_HTTPS':
      return t('marketing.profileLinks.notHttps');
    case 'WRONG_SITE':
      return t('marketing.profileLinks.wrongSite', { vars: { name, sites: profileLinkSites(platform) } });
    case 'URL_TOO_LONG':
      return t('marketing.profileLinks.urlTooLong', { vars: { max: BRAND_SOCIAL_LIMITS.url } });
  }
}

/** The hover text a visitor sees when the row's own is empty. */
export const defaultTooltip = (t: Translate, platform: BrandSocialPlatform) => brandSocialTooltip(t, platform, '');

/** The same rules the server applies (social.profileLinks.rules.ts), said first and per field. */
export const profileLinksSchema = (t: Translate) =>
  z.object({
    links: z.array(
      z
        .object({
          platform: z.enum(BRAND_SOCIAL_PLATFORMS),
          enabled: z.boolean(),
          url: z.string(),
          tooltip: z.string().refine((value) => value.trim().length <= BRAND_SOCIAL_LIMITS.tooltip, {
            message: t('marketing.profileLinks.tooltipTooLong', { vars: { max: BRAND_SOCIAL_LIMITS.tooltip } }),
          }),
        })
        .superRefine((row, ctx) => {
          const issue = brandSocialUrlIssue(row.platform, row.url, row.enabled);
          if (issue) ctx.addIssue({ code: 'custom', path: ['url'], message: profileLinkIssueText(t, row.platform, issue) });
        })
    ),
  });

export interface ProfileLinksFormProps {
  links: readonly Partial<BrandSocialLinkSetting>[];
  /** When the rows were last saved, already formatted; null when never. */
  lastSaved: string | null;
  /** Only a Super Admin or a Marketing Manager may change them; everyone else reads. */
  canEdit: boolean;
  onSubmit: (links: ProfileLinkRowValues[]) => Promise<void>;
}
