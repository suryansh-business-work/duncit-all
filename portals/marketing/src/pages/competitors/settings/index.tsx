import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Box, Skeleton, Stack, Typography } from '@mui/material';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { SectionCard, type PortalTourStep } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import { useUserData } from '@duncit/user-context';
import { parseApiError } from '@duncit/utils';
import CompetitorsLayout from '../CompetitorsLayout';
import { canManageCompetitors } from '../paths';
import { COMPETITOR_SETTINGS, UPDATE_COMPETITOR_SETTINGS } from '../queries';
import SettingsForm, { WeightsForm, type SectionKeys } from '../settings-form';
import { useAction } from '../useAction';
import { useBusinesses } from '../useBusinesses';
import type { Settings } from '../types';
import BusinessesTab from './BusinessesTab';
import ConnectionsCard from './ConnectionsCard';

type Tab = 'sync' | 'ai' | 'weights' | 'businesses' | 'intel';

const tabItems = (t: Translate): DuncitTabItem<Tab>[] => [
  { value: 'sync', label: t('marketing.competitors.settings.tabSync') },
  { value: 'ai', label: t('marketing.competitors.settings.tabAi') },
  { value: 'weights', label: t('marketing.competitors.settings.tabWeights') },
  { value: 'businesses', label: t('marketing.competitors.settings.tabBusinesses') },
  { value: 'intel', label: t('marketing.competitors.settings.tabIntel') },
];

const SYNC_KEYS: SectionKeys = {
  switches: ['sync_enabled', 'auto_attach_links', 'read_whatsapp'],
  numbers: ['sync_every_hours', 'posts_per_source', 'pages_per_site', 'messages_per_group', 'retention_days'],
};
const AI_KEYS: SectionKeys = {
  switches: ['analysis_enabled', 'discovery_enabled'],
  numbers: ['analysis_every_days', 'suggestions_per_analysis', 'discovery_every_days', 'candidates_per_search'],
};
const INTEL_KEYS: SectionKeys = { switches: ['intel_index', 'intel_own_knowledge'], numbers: [] };

const tour = (t: Translate): PortalTourStep[] => [{ anchor: 'competitors-settings-tabs', title: t('marketing.competitors.tour.settingsTitle'), body: t('marketing.competitors.tour.settingsBody') }];

interface PanelProps {
  tab: Exclude<Tab, 'businesses'>;
  settings: Settings;
  readOnly: boolean;
  busy: boolean;
  onSave: (input: Record<string, unknown>) => Promise<boolean>;
}

/** The section of the settings a tab shows. */
function SettingsPanel({ tab, settings, readOnly, busy, onSave }: Readonly<PanelProps>) {
  const { t } = useTranslation();
  const form = { settings, readOnly, busy, onSubmit: onSave };
  if (tab === 'sync') {
    return (
      <Stack spacing={2}>
        <ConnectionsCard settings={settings} />
        <SectionCard title={t('marketing.competitors.settings.syncTitle')} subtitle={t('marketing.competitors.settings.syncSubtitle')}>
          <SettingsForm keys={SYNC_KEYS} {...form} />
        </SectionCard>
      </Stack>
    );
  }
  if (tab === 'ai') {
    return (
      <SectionCard title={t('marketing.competitors.settings.aiTitle')} subtitle={t('marketing.competitors.settings.aiSubtitle')}>
        <SettingsForm keys={AI_KEYS} {...form} />
      </SectionCard>
    );
  }
  if (tab === 'weights') {
    return (
      <SectionCard title={t('marketing.competitors.settings.weightsTitle')} subtitle={t('marketing.competitors.settings.weightsSubtitle')}>
        <WeightsForm weights={settings.weights} readOnly={readOnly} busy={busy} onSubmit={(weights) => onSave({ weights })} />
      </SectionCard>
    );
  }
  return (
    <SectionCard title={t('marketing.competitors.settings.intelTitle')} subtitle={t('marketing.competitors.settings.intelSubtitle')}>
      <Stack spacing={1.5}>
        <Typography variant="body2" data-testid="intel-documents">
          {t('marketing.competitors.settings.intelDocuments', { vars: { count: String(settings.intel_documents) } })}
        </Typography>
        <SettingsForm keys={INTEL_KEYS} {...form} />
      </Stack>
    </SectionCard>
  );
}

/** Marketing › Competitors › Settings: the sync, the AI and the search, the weights, the businesses and Intel. */
export default function CompetitorsSettingsPage() {
  const { t } = useTranslation();
  const { user } = useUserData();
  const readOnly = !canManageCompetitors(user?.roles);
  const state = useBusinesses();
  const tabs = useTabParam<Tab>({ items: tabItems(t), fallback: 'sync' });
  const { busy, run } = useAction();
  const { data, error } = useQuery<{ competitorSettings: Settings }>(COMPETITOR_SETTINGS, { fetchPolicy: 'cache-and-network' });
  const [update] = useMutation<{ updateCompetitorSettings: Settings }>(UPDATE_COMPETITOR_SETTINGS, { refetchQueries: [COMPETITOR_SETTINGS], awaitRefetchQueries: true });
  const settings = data?.competitorSettings;
  const save = (input: Record<string, unknown>) => run('settings', () => update({ variables: { input } }), t('marketing.competitors.saved'));

  return (
    <CompetitorsLayout
      id="settings"
      title={t('marketing.competitors.settings.title')}
      subtitle={t('marketing.competitors.settings.subtitle')}
      summary={t('marketing.competitors.settings.introSummary')}
      steps={[t('marketing.competitors.settings.introStep1'), t('marketing.competitors.settings.introStep2'), t('marketing.competitors.settings.introStep3')]}
      tour={tour(t)}
      state={state}
      needsBusiness={false}
    >
      <Box data-tour="competitors-settings-tabs">
        <DuncitTabs {...tabs} idPrefix="competitor-settings" variant="scrollable" scrollButtons="auto" />
      </Box>
      {readOnly && <Alert severity="info">{t('marketing.competitors.settings.readOnly')}</Alert>}
      {Boolean(error) && <Alert severity="error">{parseApiError(error)}</Alert>}
      <Box {...tabPanelProps('competitor-settings', tabs.value)}>
        {tabs.value === 'businesses' && <BusinessesTab state={state} readOnly={readOnly} defaults={settings?.weights ?? []} />}
        {tabs.value !== 'businesses' && settings && <SettingsPanel tab={tabs.value} settings={settings} readOnly={readOnly} busy={busy} onSave={save} />}
        {tabs.value !== 'businesses' && !settings && !error && <Skeleton variant="rectangular" height={240} sx={{ borderRadius: 2 }} data-testid="settings-loading" />}
      </Box>
    </CompetitorsLayout>
  );
}
