import type { ReactNode } from 'react';
import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { ClickstreamAccess } from '../common/access';
import ClickstreamPage, { type ClickstreamTab } from '../common/ClickstreamPage';
import QueryState from '../common/QueryState';
import { CLICKSTREAM_COPY } from '../copy';
import AccessTab from './AccessTab';
import EffectiveTab from './EffectiveTab';
import HistoryTab from './HistoryTab';
import ImportExportTab from './ImportExportTab';
import { ExclusionsTab, PrivacyTab, RecordingTab } from './PrivacyTabs';
import type { ClickstreamConfig } from './queries';
import RegistryTab from './RegistryTab';
import RulesManager from './RulesManager';
import SamplingCard from './SamplingCard';
import { LIMIT_SPECS } from './setting-specs';
import SettingsGroupCard from './SettingsGroupCard';
import SwitchesTab from './SwitchesTab';
import { useClickstreamConfig } from './useClickstreamConfig';
import { run } from '../common/run';

const VIEW = ['clickstream.analytics.global.view'] as const;

/** Reads the configuration once for every tab that needs it, with its own loading and error states. */
function WithConfig({ children }: Readonly<{ children: (config: ClickstreamConfig) => ReactNode }>) {
  const { config, loading, error, refetch } = useClickstreamConfig();
  return (
    <QueryState loading={loading && !config} error={error} onRetry={() => run(refetch(), 'ConfigurationPage')} testId="clickstream-config">
      {config && children(config)}
    </QueryState>
  );
}

function FeaturesTab({ config, canManage }: Readonly<{ config: ClickstreamConfig; canManage: boolean }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2}>
      <SamplingCard config={config} canManage={canManage} />
      <SettingsGroupCard config={config} part="limits" specs={LIMIT_SPECS} title={t('analytics.clickstream.limits.title')} subtitle={t('analytics.clickstream.limits.subtitle')} canManage={canManage} />
    </Stack>
  );
}

const manage = (access: ClickstreamAccess) => access.can('clickstream.config.manage');

/** Analytics › Clickstream & Behaviour › Configuration — what every app collects, for whom, and who may change it. */
export default function ClickstreamConfigurationPage() {
  const tab = (value: string, label: string, render: (config: ClickstreamConfig, access: ClickstreamAccess) => ReactNode, permissions: ClickstreamTab['permissions'] = VIEW): ClickstreamTab => ({
    value,
    label,
    permissions,
    render: (access) => <WithConfig>{(config) => render(config, access)}</WithConfig>,
  });
  const tabs: ClickstreamTab[] = [
    tab('switches', 'analytics.clickstream.configuration.tabSwitches', (config, access) => <SwitchesTab config={config} canManage={manage(access)} />),
    tab('platform', 'analytics.clickstream.configuration.tabPlatform', (config, access) => (
      <RulesManager config={config} canManage={manage(access)} scopes={['PLATFORM', 'APP_VERSION']} tableId="clickstream-platform-rules" />
    )),
    tab('features', 'analytics.clickstream.configuration.tabFeatures', (config, access) => <FeaturesTab config={config} canManage={manage(access)} />),
    tab('sampling', 'analytics.clickstream.configuration.tabSampling', (config, access) => (
      <Stack spacing={2}>
        <SamplingCard config={config} canManage={manage(access)} />
        <RulesManager config={config} canManage={manage(access)} scopes={['GLOBAL', 'PLATFORM', 'APP_VERSION', 'SEGMENT']} tableId="clickstream-sampling-rules" />
      </Stack>
    )),
    tab('recording', 'analytics.clickstream.configuration.tabRecording', (config, access) => (
      <RecordingTab config={config} canManage={manage(access)} canManageRecording={access.can('clickstream.recording_config.manage')} />
    )),
    tab('exclusions', 'analytics.clickstream.configuration.tabExclusions', (config, access) => <ExclusionsTab config={config} canManage={manage(access)} />),
    { value: 'registry', label: 'analytics.clickstream.configuration.tabRegistry', permissions: VIEW, render: () => <RegistryTab /> },
    tab('privacy', 'analytics.clickstream.configuration.tabPrivacy', (config) => <PrivacyTab config={config} />),
    { value: 'effective', label: 'analytics.clickstream.configuration.tabEffective', permissions: VIEW, render: () => <EffectiveTab /> },
    tab('rules', 'analytics.clickstream.configuration.tabRules', (config, access) => <RulesManager config={config} canManage={manage(access)} tableId="clickstream-all-rules" />),
    tab('history', 'analytics.clickstream.configuration.tabHistory', (config, access) => <HistoryTab currentVersion={config.version} canManage={manage(access)} />, ['clickstream.audit.view']),
    { value: 'import-export', label: 'analytics.clickstream.configuration.tabImportExport', permissions: VIEW, render: (access) => <ImportExportTab canManage={manage(access)} /> },
    { value: 'access', label: 'analytics.clickstream.configuration.tabAccess', permissions: ['clickstream.config.manage'], render: () => <AccessTab /> },
  ];
  return <ClickstreamPage id="clickstream-configuration-page" copy={CLICKSTREAM_COPY.configuration} tabs={tabs} />;
}
