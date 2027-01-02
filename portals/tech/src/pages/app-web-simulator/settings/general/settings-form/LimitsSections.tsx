import { useTranslation } from '@duncit/app-settings';
import { NumberField, Section, type SectionProps } from './Section';

/** How many browsers, for how long. */
export function LimitsSection({ control }: Readonly<SectionProps>) {
  const { t } = useTranslation();
  return (
    <Section title={t('simulatorAdmin.settings.limitsTitle')}>
      <NumberField control={control} name="limits.max_sessions" bound="max_sessions" label={t('simulatorAdmin.settings.maxSessions')} hint={t('simulatorAdmin.settings.maxSessionsHint')} />
      <NumberField control={control} name="limits.max_sessions_per_user" hint={t('simulatorAdmin.settings.maxPerUserAbout')} bound="max_sessions_per_user" label={t('simulatorAdmin.settings.maxPerUser')} />
      <NumberField control={control} name="limits.max_session_minutes" hint={t('simulatorAdmin.settings.sessionMinutesAbout')} bound="max_session_minutes" label={t('simulatorAdmin.settings.sessionMinutes')} />
      <NumberField control={control} name="limits.idle_minutes" bound="idle_minutes" label={t('simulatorAdmin.settings.idleMinutes')} hint={t('simulatorAdmin.settings.idleHint')} />
      <NumberField control={control} name="limits.max_recording_minutes" hint={t('simulatorAdmin.settings.recordingMinutesAbout')} bound="max_recording_minutes" label={t('simulatorAdmin.settings.recordingMinutes')} />
      <NumberField control={control} name="limits.max_renders_per_user" hint={t('simulatorAdmin.settings.rendersAbout')} bound="max_renders_per_user" label={t('simulatorAdmin.settings.rendersPerUser')} />
    </Section>
  );
}

/** How long the logs are kept. */
export function RetentionSection({ control }: Readonly<SectionProps>) {
  const { t } = useTranslation();
  return (
    <Section title={t('simulatorAdmin.settings.retentionTitle')}>
      <NumberField control={control} name="retention.activity_days" hint={t('simulatorAdmin.settings.activityDaysAbout')} bound="activity_days" label={t('simulatorAdmin.settings.activityDays')} />
      <NumberField control={control} name="retention.security_days" bound="security_days" label={t('simulatorAdmin.settings.securityDays')} hint={t('simulatorAdmin.settings.securityDaysHint')} />
    </Section>
  );
}
