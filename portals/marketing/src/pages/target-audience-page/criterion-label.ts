import type { Translator } from '@duncit/app-settings';
import { genderOptions, platformOptions, PROVIDER_OPTIONS, PUSH_OPTIONS, STATUS_OPTIONS, VISIBILITY_OPTIONS, type AudienceListFilterRow, type Option } from './helpers';

type T = Translator['t'];

/** Each filter's name by the key it is saved under. Written out: the translation gate greps for the literal. */
const names = (t: T): Record<string, string> => ({
  age: t('marketing.targetAudience.age'),
  gender: t('marketing.targetAudience.gender'),
  locale: t('marketing.common.language'),
  country: t('marketing.common.country'),
  state: t('marketing.targetAudience.state'),
  city: t('marketing.common.city'),
  zone: t('marketing.common.zone'),
  pincode: t('marketing.targetAudience.pincode'),
  push_platform: t('marketing.targetAudience.pushReachable'),
  whatsapp: t('marketing.targetAudience.whatsappVerified'),
  email_verified: t('marketing.targetAudience.emailVerified'),
  phone_verified: t('marketing.targetAudience.phoneVerified'),
  interest_category: t('marketing.targetAudience.interests'),
  has_email: t('marketing.targetAudience.hasEmail'),
  has_phone: t('marketing.targetAudience.hasPhone'),
  has_whatsapp_number: t('marketing.targetAudience.hasWhatsappNumber'),
  email_opted_out: t('marketing.targetAudience.emailOptedOut'),
  whatsapp_opted_out: t('marketing.targetAudience.whatsappOptedOut'),
  status: t('shell.common.status'),
  role: t('shell.nav.roles'),
  last_login_provider: t('marketing.targetAudience.signedInWith'),
  profile_visibility: t('marketing.targetAudience.profile'),
  is_host: t('marketing.targetAudience.isHost'),
  is_venue_owner: t('marketing.targetAudience.isVenueOwner'),
  is_ecomm_partner: t('marketing.targetAudience.isEcommPartner'),
  created_at: t('marketing.targetAudience.joined'),
  last_login_at: t('marketing.targetAudience.lastActive'),
  last_active: t('marketing.targetAudience.lastUsed'),
  platform_used: t('marketing.targetAudience.platformsUsed'),
  survey_completed: t('marketing.targetAudience.onboardingSurveyDone'),
  first_time_user: t('marketing.targetAudience.neverEngaged'),
  has_booked: t('marketing.targetAudience.hasBooked'),
  last_booked_at: t('marketing.targetAudience.lastBooked'),
  pods_attended: t('marketing.targetAudience.podsAttended'),
  campaign_received: t('marketing.targetAudience.campaignReceived'),
  campaign_opened: t('marketing.targetAudience.campaignOpened'),
  campaign_clicked: t('marketing.targetAudience.campaignClicked'),
});

/** What a filter of fixed values calls each of them. */
const choices = (t: T, field: string): Option[] =>
  ({
    gender: genderOptions(t),
    platform_used: platformOptions(t),
    push_platform: PUSH_OPTIONS,
    status: STATUS_OPTIONS,
    last_login_provider: PROVIDER_OPTIONS,
    profile_visibility: VISIBILITY_OPTIONS,
  })[field] ?? [];

/** The filters that ask how many days ago. */
const HOW_LONG_AGO = new Set(['last_active', 'campaign_received', 'campaign_opened', 'campaign_clicked']);

function sinceText(t: T, f: AudienceListFilterRow): string {
  if (f.op === 'is_true') return t('marketing.targetAudience.since.ever');
  if (f.op === 'is_false') return t('marketing.targetAudience.since.never');
  const vars = { days: f.value ?? '' };
  return f.op === 'gte' ? t('marketing.targetAudience.since.notWithinDays', { vars }) : t('marketing.targetAudience.since.withinDays', { vars });
}

function valueText(t: T, f: AudienceListFilterRow): string {
  const value = f.value ?? '';
  const called = (one: string) => choices(t, f.field).find((option) => option.value === one)?.label ?? one;
  switch (f.op) {
    case 'is_true':
      return t('marketing.targetAudience.yes');
    case 'is_false':
      return t('marketing.targetAudience.no');
    case 'between':
      return t('marketing.targetAudience.range', { vars: { from: f.values[0] ?? '', to: f.values[1] ?? '' } });
    case 'gte':
      return t('marketing.targetAudience.rangeFrom', { vars: { from: value } });
    case 'lte':
      return t('marketing.targetAudience.rangeTo', { vars: { to: value } });
    default:
      return f.values.length > 0 ? f.values.map(called).join(', ') : called(value);
  }
}

/** A saved filter in words: "City: Pune, Goa", "Last used Duncit: not in the last 30 days". */
export function criterionLabel(t: T, f: AudienceListFilterRow): string {
  const name = names(t)[f.field] ?? f.field;
  const asked = HOW_LONG_AGO.has(f.field) ? sinceText(t, f) : valueText(t, f);
  return asked ? t('marketing.targetAudience.criterion', { vars: { name, asked } }) : name;
}
