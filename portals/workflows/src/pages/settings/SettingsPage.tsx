import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { PageHeader, QueryGuard } from '@duncit/ui';
import { SETTINGS } from '../../graphql/operations';
import type { Settings } from '../../lib/types';
import GeneralForm from './general-form';
import PauseCard from './PauseCard';
import SafetyForm from './safety-form';

const PREFIX = 'workflow-settings';

/** How every workflow runs, and what always waits for a person. Route: /settings */
export default function SettingsPage() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ workflowSettings: Settings }>(SETTINGS, { fetchPolicy: 'cache-and-network' });
  const settings = data?.workflowSettings;
  const items = useMemo(
    () => [
      { value: 'general' as const, label: t('workflows.settings.tabGeneral') },
      { value: 'safety' as const, label: t('workflows.settings.tabSafety') },
    ],
    [t]
  );
  const tabs = useTabParam<'general' | 'safety'>({ items, fallback: 'general' });
  return (
    <Stack spacing={2}>
      <PageHeader title={t('workflows.settings.title')} subtitle={t('workflows.settings.subtitle')} />
      <QueryGuard loading={loading && !settings} error={settings ? undefined : error}>
        {settings ? (
          <Stack spacing={2}>
            <PauseCard settings={settings} />
            <DuncitTabs {...tabs} idPrefix={PREFIX} searchable={false} />
            <div {...tabPanelProps(PREFIX, tabs.value)}>{tabs.value === 'general' ? <GeneralForm settings={settings} /> : <SafetyForm settings={settings} />}</div>
          </Stack>
        ) : null}
      </QueryGuard>
    </Stack>
  );
}
