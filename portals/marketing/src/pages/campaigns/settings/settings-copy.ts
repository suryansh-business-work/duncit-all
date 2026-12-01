import type { T } from '../labels';
import type { NumberSetting, SettingsSection } from './campaign-settings-form/campaign-settings.types';

// Every key is written out: the translation gate greps for the literal.

export const sectionLabel = (t: T, section: SettingsSection): string =>
  ({
    general: t('marketing.campaigns.settings.general'),
    email: t('marketing.campaigns.settings.email'),
    whatsapp: t('marketing.campaigns.settings.whatsapp'),
    app: t('marketing.campaigns.settings.app'),
    social: t('marketing.campaigns.settings.social'),
  })[section];

interface FieldCopy {
  label: string;
  hint: string;
}

/** What each number is, and what it does. */
export const numberCopy = (t: T, name: NumberSetting): FieldCopy =>
  ({
    attribution_days: { label: t('marketing.campaigns.settings.attributionDays'), hint: t('marketing.campaigns.settings.attributionDaysHint') },
    email_per_minute: { label: t('marketing.campaigns.settings.emailPerMinute'), hint: t('marketing.campaigns.settings.emailPerMinuteHint') },
    email_cap_count: { label: t('marketing.campaigns.settings.emailCapCount'), hint: t('marketing.campaigns.settings.emailCapCountHint') },
    email_cap_days: { label: t('marketing.campaigns.settings.emailCapDays'), hint: t('marketing.campaigns.settings.emailCapDaysHint') },
    whatsapp_per_minute: { label: t('marketing.campaigns.settings.whatsappPerMinute'), hint: t('marketing.campaigns.settings.whatsappPerMinuteHint') },
    whatsapp_low_wallet: { label: t('marketing.campaigns.settings.lowWallet'), hint: t('marketing.campaigns.settings.lowWalletHint') },
    app_per_minute: { label: t('marketing.campaigns.settings.appPerMinute'), hint: t('marketing.campaigns.settings.appPerMinuteHint') },
    popup_days: { label: t('marketing.campaigns.settings.popupDays'), hint: t('marketing.campaigns.settings.popupDaysHint') },
    social_sync_hours: { label: t('marketing.campaigns.settings.socialSync'), hint: t('marketing.campaigns.settings.socialSyncHint') },
    social_insight_days: { label: t('marketing.campaigns.settings.socialInsight'), hint: t('marketing.campaigns.settings.socialInsightHint') },
  })[name];
