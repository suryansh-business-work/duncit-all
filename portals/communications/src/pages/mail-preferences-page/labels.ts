import type { Translator } from '@duncit/app-settings';
import { OPT_OUT_REASONS, optOutReasonLabels } from '@duncit/utils';

type T = Translator['t'];

/** What the person did. Keyed by the trigger the server sends; written out so every key is a literal. */
const triggers = (t: T): Record<string, string> => ({
  SIGNUP: t('mailPreference.analytics.trigger.signup'),
  SETTINGS: t('mailPreference.analytics.trigger.settings'),
  SETTINGS_ALL: t('mailPreference.analytics.trigger.settingsAll'),
  UNSUBSCRIBE_LINK: t('mailPreference.analytics.trigger.unsubscribeLink'),
  UNSUBSCRIBE_LINK_ALL: t('mailPreference.analytics.trigger.unsubscribeLinkAll'),
  REPLY_KEYWORD: t('mailPreference.analytics.trigger.replyKeyword'),
  TEAM_RECORDED: t('mailPreference.analytics.trigger.teamRecorded'),
});

const sources = (t: T): Record<string, string> => ({
  MWEB: t('mailPreference.analytics.sources.mweb'),
  NATIVE: t('mailPreference.analytics.sources.native'),
  WEBSITE: t('mailPreference.analytics.sources.website'),
  PORTAL: t('mailPreference.analytics.sources.portal'),
  CRM: t('mailPreference.analytics.sources.crm'),
  SERVER: t('mailPreference.analytics.sources.server'),
});

/** How the change was made, or that it was not recorded. */
export const triggerLabel = (t: T, trigger: string): string =>
  triggers(t)[trigger] ?? t('mailPreference.analytics.notRecorded');

/** The triggers one channel can carry, as a column filter's options. */
export const triggerOptions = (t: T, keys: readonly string[]) =>
  keys.map((value) => ({ value, label: triggerLabel(t, value) }));

/** Where the change was made. A store build names its OS; anything else adds the host it came from. */
export function sourceLabel(t: T, source: string, detail: string): string {
  if (!source) return t('mailPreference.analytics.notRecorded');
  if (source === 'NATIVE' && detail === 'android') return t('mailPreference.analytics.sources.nativeAndroid');
  if (source === 'NATIVE' && detail === 'ios') return t('mailPreference.analytics.sources.nativeIos');
  const name = sources(t)[source] ?? source;
  return detail ? `${name} · ${detail}` : name;
}

/** Why. An opt-in has no why; an opt-out with no answer says so. */
export function reasonLabel(t: T, row: { enabled: boolean; reason: string; trigger: string }): string {
  if (row.enabled) return '—';
  const labels: Record<string, string> = optOutReasonLabels(t);
  if (row.reason) return labels[row.reason] ?? row.reason;
  return row.trigger ? t('mailPreference.analytics.notGiven') : t('mailPreference.analytics.notRecorded');
}

export const reasonOptions = (t: T) => {
  const labels = optOutReasonLabels(t);
  return OPT_OUT_REASONS.map((value) => ({ value, label: labels[value] }));
};

export const actionLabel = (t: T, enabled: boolean): string =>
  enabled ? t('mailPreference.analytics.actionOptIn') : t('mailPreference.analytics.actionOptOut');

/** Whether a kind of message reaches them now — a state, not something they did. */
export const receivesLabel = (t: T, enabled: boolean): string =>
  enabled ? t('mailPreference.analytics.details.on') : t('mailPreference.analytics.details.off');

export const MAIL_TRIGGERS = ['SIGNUP', 'SETTINGS', 'SETTINGS_ALL', 'UNSUBSCRIBE_LINK', 'UNSUBSCRIBE_LINK_ALL', 'TEAM_RECORDED'] as const;
export const WA_TRIGGERS = ['SIGNUP', 'SETTINGS', 'SETTINGS_ALL', 'REPLY_KEYWORD', 'TEAM_RECORDED'] as const;
