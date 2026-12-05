import { useCallback, useRef, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box } from '@mui/material';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { useTranslation } from '@duncit/app-settings';
import WaAutomation from '../wa-automation';
import WaDashboard from '../wa-dashboard';
import WaActivity from '../wa-hub/activity';
import WaLogs from '../wa-logs';
import WaSettings from '../wa-settings';
import WaDelivery, { DeliveryDiagnostics, WebhookLogs } from '../wa-delivery';
import { WaTestForm } from '../wa-test-form';
import AisensyCampaigns from '../wa-aisensy/AisensyCampaigns';
import AisensyTemplates from '../wa-aisensy/AisensyTemplates';
import type { CampaignRow } from '../wa-aisensy/helpers';
import { WaCampaignForm, valuesFromCampaign, type WaCampaignValues } from '../wa-campaign-form';
import { useWaCampaignActions } from '../useWaCampaignActions';
import { useLogCampaignParam } from '../useLogCampaignParam';
import WaPageHeader from '../WaPageHeader';
import { aisensyTabs, type AisensyTab } from '../tabs';
import {
  WA_CAMPAIGN_SETUP,
  type WaAudienceList,
  type WaCampaignNameOption,
  type WaCampaignRow,
  type WaCampaignVariable,
} from '../queries';

interface SetupData {
  waCampaignConfigured: boolean;
  waCampaignNames: WaCampaignNameOption[];
  waCampaignVariables: WaCampaignVariable[];
  audienceLists: WaAudienceList[];
}

/**
 * WhatsApp › AiSensy: what it costs, what can be sent, what those templates
 * say, and everything that went out.
 *
 * A send starts from the campaign you are looking at under Campaigns — there is
 * no separate "new send" screen to pick the campaign again in. The API key is
 * not asked for here either; it comes from the Tech portal, server-side.
 */
export default function AisensyWhatsappPage() {
  const { t } = useTranslation();
  const refetchRef = useRef<(() => void) | null>(null);
  const tabs = useTabParam<AisensyTab>({ items: aisensyTabs(t), fallback: 'dashboard' });
  const tab = tabs.value;
  const logFilter = useLogCampaignParam();
  const [formOpen, setFormOpen] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const [prefill, setPrefill] = useState<WaCampaignValues | null>(null);
  const [sendFor, setSendFor] = useState('');

  const { data, refetch } = useQuery<SetupData>(WA_CAMPAIGN_SETUP, {
    fetchPolicy: 'cache-and-network',
  });

  const onChanged = useCallback(() => {
    refetch().catch(() => undefined);
    refetchRef.current?.();
  }, [refetch]);

  const actions = useWaCampaignActions(onChanged);
  const configured = data?.waCampaignConfigured !== false;

  /** Send this campaign: the form opens already pointed at it. */
  const startSend = useCallback((campaign: CampaignRow) => {
    setPrefill(null);
    setSendFor(campaign.name);
    setFormOpen(true);
  }, []);

  const startTest = useCallback((campaign: CampaignRow) => {
    setSendFor(campaign.name);
    setTestOpen(true);
  }, []);

  /** Repeat a past send: the form opens carrying it, and the original is left
   * exactly as it was. */
  const duplicate = (campaign: WaCampaignRow) => {
    setPrefill(valuesFromCampaign(campaign));
    setSendFor(campaign.wa_campaign_name);
    setFormOpen(true);
  };

  const submit = async (input: Parameters<typeof actions.send>[0]) => {
    const ok = await actions.send(input);
    if (ok) setFormOpen(false);
  };

  return (
    <Box sx={{ p: 2 }}>
      <WaPageHeader title={t('shell.nav.aisensy')}>{t('marketing.whatsappCampaigns.aisensyPageIntro')}</WaPageHeader>

      <DuncitTabs {...tabs} idPrefix="whatsapp" sx={{ mb: 2 }} />
      <Box {...tabPanelProps('whatsapp', tabs.value)}>
        {!configured && tab !== 'settings' && (
          <Alert severity="warning" sx={{ mb: 2 }} data-testid="whatsapp-not-configured">
            {t('marketing.whatsappCampaigns.aisensyNotConfigured')}
          </Alert>
        )}

        {tab === 'dashboard' && <WaDashboard />}
        {tab === 'activity' && <WaActivity />}
        {tab === 'campaigns' && (
          <AisensyCampaigns
            names={data?.waCampaignNames ?? []}
            onSend={startSend}
            onTest={startTest}
            onOpenLogs={logFilter.openLogsFor}
          />
        )}
        {tab === 'templates' && <AisensyTemplates onOpenLogs={logFilter.openLogsFor} />}
        {tab === 'automation' && <WaAutomation />}
        {tab === 'logs' && (
          <WaLogs
            audienceLists={data?.audienceLists ?? []}
            actions={actions}
            onDuplicate={duplicate}
            refetchRef={refetchRef}
            campaigns={logFilter.campaigns}
            onClearCampaigns={logFilter.clear}
          />
        )}
        {tab === 'delivery' && <WaDelivery />}
        {tab === 'webhooks' && <WebhookLogs />}
        {tab === 'diagnostics' && <DeliveryDiagnostics />}
        {tab === 'settings' && (
          <WaSettings
            names={data?.waCampaignNames ?? []}
            namesBusy={actions.namesBusy}
            onAddName={actions.addName}
            onDeleteName={actions.removeName}
          />
        )}
      </Box>

      <WaCampaignForm
        open={formOpen}
        busy={actions.sending}
        initial={prefill}
        campaignName={sendFor}
        names={data?.waCampaignNames ?? []}
        audienceLists={data?.audienceLists ?? []}
        variables={data?.waCampaignVariables ?? []}
        onClose={() => setFormOpen(false)}
        onSubmit={submit}
      />

      <WaTestForm
        open={testOpen}
        busy={actions.testing}
        campaignName={sendFor}
        names={data?.waCampaignNames ?? []}
        onClose={() => setTestOpen(false)}
        onSubmit={actions.testMessage}
      />
    </Box>
  );
}
