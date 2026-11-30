import type { Translator } from '@duncit/app-settings';
import type { CrmAudienceField, FieldOption } from './types';

type T = Translator['t'];

// Every key is written out: the translation gate greps for the literal, and a
// composed one reads as shipped but never rendered.

export const leadTypeLabel = (t: T, type: string): string =>
  ({
    VENUE_LEAD: t('marketing.crmAudience.leadType.venue'),
    HOST_LEAD: t('marketing.crmAudience.leadType.host'),
    ECOMM_LEAD: t('marketing.crmAudience.leadType.ecomm'),
    CREATOR_LEAD: t('marketing.crmAudience.leadType.creator'),
    COMMUNITY_LEAD: t('marketing.crmAudience.leadType.community'),
  })[type] ?? type;

export const groupLabel = (t: T, group: string): string =>
  ({
    CONTACT: t('marketing.crmAudience.groups.contact'),
    EMAIL_QUALITY: t('marketing.crmAudience.groups.emailQuality'),
    CONSENT: t('marketing.crmAudience.groups.consent'),
    PIPELINE: t('marketing.crmAudience.groups.pipeline'),
    LOCATION: t('marketing.crmAudience.groups.location'),
    CATEGORY: t('marketing.crmAudience.groups.category'),
    QUALITY: t('marketing.crmAudience.groups.quality'),
    ACTIVITY: t('marketing.crmAudience.groups.activity'),
    DATES: t('marketing.crmAudience.groups.dates'),
    ACCOUNT: t('marketing.crmAudience.groups.account'),
    CAMPAIGNS: t('marketing.crmAudience.groups.campaigns'),
    CLEANUP: t('marketing.crmAudience.groups.cleanup'),
    VENUE: t('marketing.crmAudience.groups.venue'),
    HOST: t('marketing.crmAudience.groups.host'),
    CREATOR: t('marketing.crmAudience.groups.creator'),
    COMMUNITY: t('marketing.crmAudience.groups.community'),
    ECOMM: t('marketing.crmAudience.groups.ecomm'),
    CUSTOM: t('marketing.crmAudience.groups.custom'),
  })[group] ?? group;

export const opLabel = (t: T, op: string): string =>
  ({
    is_true: t('marketing.crmAudience.ops.isTrue'),
    is_false: t('marketing.crmAudience.ops.isFalse'),
    in: t('marketing.crmAudience.ops.in'),
    not_in: t('marketing.crmAudience.ops.notIn'),
    contains: t('marketing.crmAudience.ops.contains'),
    not_contains: t('marketing.crmAudience.ops.notContains'),
    between: t('marketing.crmAudience.ops.between'),
    gte: t('marketing.crmAudience.ops.gte'),
    lte: t('marketing.crmAudience.ops.lte'),
    last_days: t('marketing.crmAudience.ops.lastDays'),
    not_last_days: t('marketing.crmAudience.ops.notLastDays'),
    next_days: t('marketing.crmAudience.ops.nextDays'),
    today: t('marketing.crmAudience.ops.today'),
    overdue: t('marketing.crmAudience.ops.overdue'),
    set: t('marketing.crmAudience.ops.set'),
    not_set: t('marketing.crmAudience.ops.notSet'),
    ever: t('marketing.crmAudience.ops.ever'),
    never: t('marketing.crmAudience.ops.never'),
    near: t('marketing.crmAudience.ops.near'),
  })[op] ?? op;

/** A fixed value the server names by key; anything else is already what people call it. */
export function optionLabel(t: T, field: CrmAudienceField | undefined, option: FieldOption): string {
  if (option.value === '__none__') return t('marketing.crmAudience.noneSet');
  if (field?.key === 'email_quality') return emailQualityLabel(t, option.value);
  if (field?.key === 'member_platform') return platformLabel(t, option.value);
  return option.label;
}

const emailQualityLabel = (t: T, value: string): string =>
  ({
    VERIFIED: t('marketing.crmAudience.emailQuality.verified'),
    RISKY: t('marketing.crmAudience.emailQuality.risky'),
    INVALID: t('marketing.crmAudience.emailQuality.invalid'),
    UNKNOWN: t('marketing.crmAudience.emailQuality.unknown'),
    DISPOSABLE: t('marketing.crmAudience.emailQuality.disposable'),
    ROLE: t('marketing.crmAudience.emailQuality.role'),
    NOT_CHECKED: t('marketing.crmAudience.emailQuality.notChecked'),
  })[value] ?? value;

const platformLabel = (t: T, value: string): string =>
  ({
    ANDROID: t('marketing.crmAudience.platform.android'),
    IOS: t('marketing.crmAudience.platform.ios'),
    WEB: t('marketing.crmAudience.platform.web'),
  })[value] ?? value;
