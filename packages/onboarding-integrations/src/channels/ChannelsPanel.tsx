import { useMutation, useQuery } from '@apollo/client/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { QueryGuard } from '@duncit/ui';

import { useTranslation } from '../i18n';
import { ONBOARDING_CHANNEL_SETTINGS, ONBOARDING_INTEGRATION_HEALTH, SAVE_ONBOARDING_CHANNEL_SETTINGS } from '../queries';
import type { ChannelSettings, IntegrationHealth } from '../types';
import { ChannelMapForm, type ChannelMapValues } from './channel-map-form';

/**
 * Event-to-channel mapping. Email keeps its own templates; OpenWA is opt-in
 * per event, and where it replaces AiSensy the server stops the AiSensy send.
 */
export default function ChannelsPanel() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ onboardingChannelSettings: ChannelSettings }>(ONBOARDING_CHANNEL_SETTINGS);
  const { data: health } = useQuery<{ onboardingIntegrationHealth: IntegrationHealth }>(ONBOARDING_INTEGRATION_HEALTH);
  const [save] = useMutation(SAVE_ONBOARDING_CHANNEL_SETTINGS, { refetchQueries: [{ query: ONBOARDING_CHANNEL_SETTINGS }] });
  const settings = data?.onboardingChannelSettings;

  const onSubmit = async (values: ChannelMapValues) => {
    try {
      await save({ variables: { input: values } });
      notifySuccess(t('onboardingIntegrations.saved'));
    } catch (caught) {
      notifyError(caught instanceof Error && caught.message ? caught.message : t('onboardingIntegrations.saveFailed'));
    }
  };

  return (
    <QueryGuard loading={loading && !settings} error={error}>
      {settings && <ChannelMapForm settings={settings} accounts={health?.onboardingIntegrationHealth.openwa_connected_accounts ?? []} onSubmit={onSubmit} />}
    </QueryGuard>
  );
}
