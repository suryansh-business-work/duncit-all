import { useMemo } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Box, Stack } from '@mui/material';
import { notifySuccess } from '@duncit/dialogs';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { PageHeader, QueryGuard, SectionCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import { mayEditCampaignSettings } from '../channels';
import CampaignSettingsForm, { SECTIONS, type SettingsSection } from './campaign-settings-form';
import { CAMPAIGN_SETTINGS, UPDATE_CAMPAIGN_SETTINGS, type CampaignSettings } from './queries';
import { sectionLabel } from './settings-copy';
import WhatsappRatesPanel from './WhatsappRatesPanel';

/** Campaigns › Campaign Settings: quiet hours, speeds, limits, attribution and link tags. */
export default function CampaignSettingsPage() {
  const { t } = useTranslation();
  const { user } = useUserData();
  const readOnly = !mayEditCampaignSettings(user?.roles);
  const { data, loading, error } = useQuery<{ campaignSettings: CampaignSettings }>(CAMPAIGN_SETTINGS);
  const [update, saving] = useMutation<{ updateCampaignSettings: CampaignSettings }>(UPDATE_CAMPAIGN_SETTINGS, {
    // The settings have no id to be stored under, so the answer is put where it is read from.
    update: (cache, result) => {
      if (result.data) cache.writeQuery({ query: CAMPAIGN_SETTINGS, data: { campaignSettings: result.data.updateCampaignSettings } });
    },
  });
  const items = useMemo(() => SECTIONS.map((value) => ({ value, label: sectionLabel(t, value) })), [t]);
  const tabs = useTabParam<SettingsSection>({ items, fallback: 'general' });
  const section = tabs.value;
  const settings = data?.campaignSettings;

  const save = async (input: Partial<CampaignSettings>) => {
    const result = await update({ variables: { input } }).catch(() => null);
    if (result?.data) notifySuccess(t('marketing.campaigns.settings.saved'));
  };

  return (
    <Stack spacing={2} data-testid="campaign-settings">
      <PageHeader title={t('shell.nav.campaignSettings')} subtitle={t('marketing.campaigns.settings.subtitle')} />
      {readOnly && <Alert severity="info">{t('marketing.campaigns.settings.readOnly')}</Alert>}
      <DuncitTabs {...tabs} idPrefix="campaign-settings" variant="scrollable" scrollButtons="auto" />
      <Box {...tabPanelProps('campaign-settings', section)}>
        <QueryGuard loading={loading} error={error} errorText={error && parseApiError(error, t('marketing.campaigns.settings.loadFailed'))}>
          {() =>
            settings && (
              <Stack spacing={2}>
                <SectionCard title={sectionLabel(t, section)}>
                  <CampaignSettingsForm
                    key={section}
                    section={section}
                    settings={settings}
                    readOnly={readOnly}
                    busy={saving.loading}
                    errorMessage={saving.error ? parseApiError(saving.error, t('marketing.campaigns.settings.saveFailed')) : null}
                    onSubmit={save}
                  />
                </SectionCard>
                {section === 'whatsapp' && <WhatsappRatesPanel readOnly={readOnly} />}
              </Stack>
            )
          }
        </QueryGuard>
      </Box>
    </Stack>
  );
}
