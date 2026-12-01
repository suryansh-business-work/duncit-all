import type { Translator } from '@duncit/app-settings';
import type { CrmAudienceField, CrmAudienceLead, FieldOption } from './types';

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
    WA_USER_LEAD: t('marketing.crmAudience.leadType.waUser'),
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
    WHATSAPP: t('marketing.crmAudience.groups.whatsapp'),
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
  switch (field?.key) {
    case 'email_quality':
      return emailQualityLabel(t, option.value);
    case 'member_platform':
      return platformLabel(t, option.value);
    case 'wa_stage':
      return waStageLabel(t, option.value);
    case 'wa_number_status':
      return waNumberLabel(t, option.value);
    case 'lead_status':
      return statusLabel(t, option);
    default:
      return option.label;
  }
}

/** The steps of a WhatsApp lead, which the CRM stores by key. */
const waStages = (t: T): Record<string, string> => ({
  NEW: t('marketing.crmAudience.waStage.new'),
  CONTACTED: t('marketing.crmAudience.waStage.contacted'),
  REPLIED: t('marketing.crmAudience.waStage.replied'),
  INTERESTED: t('marketing.crmAudience.waStage.interested'),
  CONVERTED: t('marketing.crmAudience.waStage.converted'),
  NOT_INTERESTED: t('marketing.crmAudience.waStage.notInterested'),
});
export const waStageLabel = (t: T, value: string): string => waStages(t)[value] ?? value;

/** A status among every kind of lead's: a WhatsApp lead's says it is one, because a CRM lead can be “New” too. */
function statusLabel(t: T, option: FieldOption): string {
  const stage = waStages(t)[option.value];
  return stage ? t('marketing.crmAudience.waStage.asStatus', { vars: { stage } }) : option.label;
}

/** A lead's own status, as its list shows it. */
export const leadStatus = (t: T, lead: Pick<CrmAudienceLead, 'lead_type' | 'lead_status'>): string =>
  lead.lead_type === 'WA_USER_LEAD' ? waStageLabel(t, lead.lead_status) : lead.lead_status;

const waNumberLabel = (t: T, value: string): string =>
  ({
    UNKNOWN: t('marketing.crmAudience.waNumber.unknown'),
    ON_WHATSAPP: t('marketing.crmAudience.waNumber.on'),
    NOT_ON_WHATSAPP: t('marketing.crmAudience.waNumber.off'),
  })[value] ?? value;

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
