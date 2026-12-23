import type { WebsiteExperienceCategory, WebsiteExperienceConflictSeverity, WebsiteExperienceKind, WebsiteExperienceSource } from '@duncit/gql-types';
import type { Translate } from '@duncit/shell';
import type { StatusColorMap } from '@duncit/ui';
import type { Device, Frequency, Placement, Site, Status, Trigger } from '../types';

/** The enums both consoles draw, each mapped to its Localization key, written out in full. */

export const SITE_LABEL: Readonly<Record<Site, string>> = {
  MAIN: 'marketing.websiteExperience.site.main',
  EARNWITH: 'marketing.websiteExperience.site.earnwith',
  ADS: 'marketing.websiteExperience.site.ads',
  PARTNERS: 'marketing.websiteExperience.site.partners',
};

export const STATUS_LABEL: Readonly<Record<Status, string>> = {
  DRAFT: 'marketing.websiteExperience.status.draft',
  SCHEDULED: 'marketing.websiteExperience.status.scheduled',
  ACTIVE: 'marketing.websiteExperience.status.active',
  PAUSED: 'marketing.websiteExperience.status.paused',
  EXPIRED: 'marketing.websiteExperience.status.expired',
  ARCHIVED: 'marketing.websiteExperience.status.archived',
};

export const STATUS_COLORS: StatusColorMap = {
  DRAFT: 'default',
  SCHEDULED: 'info',
  ACTIVE: 'success',
  PAUSED: 'warning',
  EXPIRED: 'default',
  ARCHIVED: 'default',
};

export const PLACEMENT_LABEL: Readonly<Record<Placement, string>> = {
  TOP_BAR: 'marketing.websiteExperience.placement.topBar',
  HEADER: 'marketing.websiteExperience.placement.header',
  HERO: 'marketing.websiteExperience.placement.hero',
  INLINE_PRIMARY: 'marketing.websiteExperience.placement.inlinePrimary',
  INLINE_SECONDARY: 'marketing.websiteExperience.placement.inlineSecondary',
  FOOTER: 'marketing.websiteExperience.placement.footer',
  FLOATING: 'marketing.websiteExperience.placement.floating',
  POPUP: 'marketing.websiteExperience.placement.popup',
  OVERLAY: 'marketing.websiteExperience.placement.overlay',
  STICKY_BOTTOM: 'marketing.websiteExperience.placement.stickyBottom',
  PAGE: 'marketing.websiteExperience.placement.page',
  PAGE_TOP: 'marketing.websiteExperience.placement.pageTop',
  PAGE_MIDDLE: 'marketing.websiteExperience.placement.pageMiddle',
  PAGE_BOTTOM: 'marketing.websiteExperience.placement.pageBottom',
};

export const DEVICE_LABEL: Readonly<Record<Device, string>> = {
  DESKTOP: 'marketing.websiteExperience.device.desktop',
  TABLET: 'marketing.websiteExperience.device.tablet',
  MOBILE: 'marketing.websiteExperience.device.mobile',
};

export const TRIGGER_LABEL: Readonly<Record<Trigger, string>> = {
  IMMEDIATE: 'marketing.websiteExperience.trigger.immediate',
  DELAY: 'marketing.websiteExperience.trigger.delay',
  SCROLL: 'marketing.websiteExperience.trigger.scroll',
  EXIT_INTENT: 'marketing.websiteExperience.trigger.exitIntent',
};

export const FREQUENCIES = ['EVERY_VISIT', 'ONCE_PER_SESSION', 'ONCE_PER_PERIOD'] as const satisfies readonly Frequency[];

export const FREQUENCY_LABEL: Readonly<Record<Frequency, string>> = {
  EVERY_VISIT: 'marketing.websiteExperience.frequency.everyVisit',
  ONCE_PER_SESSION: 'marketing.websiteExperience.frequency.oncePerSession',
  ONCE_PER_PERIOD: 'marketing.websiteExperience.frequency.oncePerPeriod',
};

export const CATEGORIES = ['PROMOTION', 'DECORATIVE', 'BRANDING', 'INTERACTIVE'] as const satisfies readonly WebsiteExperienceCategory[];

export const CATEGORY_LABEL: Readonly<Record<WebsiteExperienceCategory, string>> = {
  PROMOTION: 'marketing.websiteExperience.category.promotion',
  DECORATIVE: 'marketing.websiteExperience.category.decorative',
  BRANDING: 'marketing.websiteExperience.category.branding',
  INTERACTIVE: 'marketing.websiteExperience.category.interactive',
};

export const KIND_LABEL: Readonly<Record<WebsiteExperienceKind, string>> = {
  CAMPAIGN: 'marketing.websiteExperience.kind.campaign',
  OCCASION: 'marketing.websiteExperience.kind.occasion',
};

export const SEVERITY_LABEL: Readonly<Record<WebsiteExperienceConflictSeverity, string>> = {
  WARNING: 'marketing.websiteExperience.conflict.warning',
  BLOCKING: 'marketing.websiteExperience.conflict.blocking',
};

export const SOURCE_LABEL: Readonly<Record<WebsiteExperienceSource, string>> = {
  PORTAL: 'marketing.websiteExperience.source.portal',
  MCP: 'marketing.websiteExperience.source.mcp',
};

/** What the log writes about. Anything newer shows as the server names it. */
export const LOG_ACTION_LABEL = {
  CREATED: 'marketing.websiteExperience.logAction.created',
  UPDATED: 'marketing.websiteExperience.logAction.updated',
  DUPLICATED: 'marketing.websiteExperience.logAction.duplicated',
  PUBLISHED: 'marketing.websiteExperience.logAction.published',
  PAUSED: 'marketing.websiteExperience.logAction.paused',
  RESUMED: 'marketing.websiteExperience.logAction.resumed',
  ARCHIVED: 'marketing.websiteExperience.logAction.archived',
  ENABLED: 'marketing.websiteExperience.logAction.enabled',
  DISABLED: 'marketing.websiteExperience.logAction.disabled',
  ROLLED_BACK: 'marketing.websiteExperience.logAction.rolledBack',
  WINNER_PICKED: 'marketing.websiteExperience.logAction.winnerPicked',
  DELETED: 'marketing.websiteExperience.logAction.deleted',
  SWITCHED_ON: 'marketing.websiteExperience.logAction.switchedOn',
  SWITCHED_OFF: 'marketing.websiteExperience.logAction.switchedOff',
  SAFEGUARDS_CHANGED: 'marketing.websiteExperience.logAction.safeguardsChanged',
} as const satisfies Record<string, string>;

/** Why something is not drawn in the preview, as the website says it. */
export const HIDDEN_REASON_LABEL = {
  DEVICE: 'marketing.websiteExperience.hidden.device',
  NO_SLOT: 'marketing.websiteExperience.hidden.noSlot',
  GROUP: 'marketing.websiteExperience.hidden.group',
  DISMISSED: 'marketing.websiteExperience.hidden.dismissed',
  WAITING_TRIGGER: 'marketing.websiteExperience.hidden.waitingTrigger',
  COOLDOWN: 'marketing.websiteExperience.hidden.cooldown',
  ENDED: 'marketing.websiteExperience.hidden.ended',
  ERROR: 'marketing.websiteExperience.hidden.error',
} as const satisfies Record<string, string>;

/** The label of a word the console may not know yet: then the word itself. */
export function wordOf(t: Translate, labels: Readonly<Record<string, string>>, word: string): string {
  return Object.hasOwn(labels, word) ? t(labels[word]) : word;
}

/** A list of words as the options of a select or a column filter. */
export const optionsOf = <T extends string>(values: readonly T[], labels: Readonly<Record<T, string>>, t: Translate) => values.map((value) => ({ value, label: t(labels[value]) }));

export const siteNames = (t: Translate, sites: readonly Site[]): string => sites.map((site) => t(SITE_LABEL[site])).join(', ');
