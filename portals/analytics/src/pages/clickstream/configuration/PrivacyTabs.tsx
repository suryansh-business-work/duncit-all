import { Alert, Chip, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { SectionCard } from '@duncit/ui';
import { ExclusionsForm, toExclusionsInput } from './exclusions-form';
import { MANAGE_CLICKSTREAM_EXCLUSIONS, type ClickstreamConfig } from './queries';
import RulesManager from './RulesManager';
import { RECORDING_SPECS } from './setting-specs';
import SettingsGroupCard from './SettingsGroupCard';
import { useConfigChange } from './useConfigChange';

/** Names as chips, or a line saying there are none. */
function NameList({ names, testId }: Readonly<{ names: readonly string[]; testId: string }>) {
  const { t } = useTranslation();
  if (names.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary" data-testid={`${testId}-empty`}>
        {t('analytics.clickstream.exclusions.none')}
      </Typography>
    );
  }
  return (
    <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }} data-testid={testId}>
      {names.map((name) => (
        <Chip key={name} size="small" label={name} />
      ))}
    </Stack>
  );
}

interface Props {
  config: ClickstreamConfig;
  canManage: boolean;
}

/** Recording Rules: how recordings are made, and the screens they run on — only the screens listed here. */
export function RecordingTab({ config, canManage, canManageRecording }: Readonly<Props & { canManageRecording: boolean }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2} data-testid="clickstream-recording">
      <Alert severity="warning">{t('analytics.clickstream.recording.onlyListed')}</Alert>
      <SettingsGroupCard config={config} part="recording" specs={RECORDING_SPECS} title={t('analytics.clickstream.recording.title')} subtitle={t('analytics.clickstream.recording.subtitle')} canManage={canManageRecording} />
      <SectionCard title={t('analytics.clickstream.recording.screens')} subtitle={t('analytics.clickstream.recording.screensSubtitle')}>
        <RulesManager config={config} canManage={canManage && canManageRecording} scopes={['SCREEN']} tableId="clickstream-recording-screens" />
      </SectionCard>
    </Stack>
  );
}

/** Exclusion Rules: screens and components nothing is ever collected on. */
export function ExclusionsTab({ config, canManage }: Readonly<Props>) {
  const { t } = useTranslation();
  const change = useConfigChange(MANAGE_CLICKSTREAM_EXCLUSIONS, 'manageClickstreamExclusions');
  return (
    <Stack spacing={2} data-testid="clickstream-exclusions">
      <Alert severity="info">{t('analytics.clickstream.exclusions.sensitiveNote')}</Alert>
      <SectionCard title={t('analytics.clickstream.exclusions.screens')}>
        <NameList names={config.privacy.excluded_screens} testId="clickstream-excluded-screens" />
      </SectionCard>
      <SectionCard title={t('analytics.clickstream.exclusions.components')}>
        <NameList names={config.privacy.excluded_components} testId="clickstream-excluded-components" />
      </SectionCard>
      {canManage && (
        <SectionCard title={t('analytics.clickstream.exclusions.change')}>
          <ExclusionsForm busy={change.busy} onSubmit={(values) => change.run({ input: toExclusionsInput(values) })} />
        </SectionCard>
      )}
    </Stack>
  );
}

/** Privacy Configuration: what is never collected, and how one person's capture is bounded. */
export function PrivacyTab({ config }: Readonly<{ config: ClickstreamConfig }>) {
  const { t } = useTranslation();
  const sensitive = config.switches.filter((one) => one.sensitive);
  return (
    <Stack spacing={2} data-testid="clickstream-privacy">
      <Alert severity="info">{t('analytics.clickstream.privacy.note')}</Alert>
      <SectionCard title={t('analytics.clickstream.privacy.sensitiveSwitches')} subtitle={t('analytics.clickstream.privacy.sensitiveSubtitle')}>
        <NameList names={sensitive.map((one) => `${one.key} · ${t(one.enabled ? 'analytics.clickstream.rules.liveNow' : 'analytics.clickstream.rules.notLive')}`)} testId="clickstream-privacy-switches" />
      </SectionCard>
      <SectionCard title={t('analytics.clickstream.exclusions.screens')}>
        <NameList names={config.privacy.excluded_screens} testId="clickstream-privacy-screens" />
      </SectionCard>
    </Stack>
  );
}
