import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import {
  crmCallNumber,
  crmCallStatusView,
  crmPickCallProvider,
  crmProviderRealtimeAi,
  crmProviderSetup,
} from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { StateView } from '@/components/StateView';
import { SURFACE } from '@/components/surface';
import { ToneChip } from '@/components/ToneChip';
import { useAiCallModels } from '@/features/calls/aiCallOptions';
import type { CallLead } from '@/features/calls/callLine';
import { useAiCall, type AiCall } from '@/features/calls/useAiCall';
import { AiCallForm } from '@/forms/ai-call';
import { CrmAppAiCallSetupDocument } from '@/graphql/call';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { AuthAlert } from '@/screens/auth/AuthAlert';
import { TabSheet } from '@/screens/lead/tabs/TabSheet';
import { ActiveWorkflowsInfo } from './ActiveWorkflowsInfo';
import { QuickPromptAdd } from './QuickPromptAdd';
import { TwilioSetupNotice } from './TwilioSetupNotice';

function Leg({ label, number }: Readonly<{ label: string; number: string }>) {
  return (
    <YStack alignItems="center" flexShrink={1}>
      <Text color="$muted" fontSize="$1" fontWeight="700">
        {label}
      </Text>
      <Text fontWeight="700" numberOfLines={1}>
        {crmCallNumber(number)}
      </Text>
    </YStack>
  );
}

interface StageProps {
  from: string;
  to: string;
  call: AiCall;
  /** The agent talks in real time (Vobiz). */
  realtime: boolean;
}

/** The call while the agent talks: from → to, the AI (and Real-time) badge and the carrier's own status. */
function AiCallStage({ from, to, call, realtime }: Readonly<StageProps>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const view = crmCallStatusView(call.status);
  return (
    <YStack {...SURFACE} alignItems="center" gap="$2" testID="ai-call-stage">
      <XStack gap="$3" alignItems="center" justifyContent="center">
        <Leg label={t('crm.components.callFrom')} number={from} />
        <MaterialIcons name="east" size={18} color={theme.muted?.val} accessibilityElementsHidden />
        <Leg label={t('crm.components.callTo')} number={to} />
      </XStack>
      <XStack gap="$2">
        <ToneChip label={t('crm.aiCall.badge')} tone="info" />
        {realtime ? <ToneChip label={t('crm.aiCall.realtimeBadge')} tone="info" /> : null}
      </XStack>
      <YStack role="status" aria-live="polite">
        <ToneChip label={t(view.labelKey)} tone={view.tone} testID="ai-call-status" />
      </YStack>
    </YStack>
  );
}

function AiCallBody({ lead, onClose }: Readonly<{ lead: CallLead; onClose: () => void }>) {
  const { t } = useTranslation();
  const setup = useGqlQuery(
    CrmAppAiCallSetupDocument,
    {},
    { fallbackError: t('crmApp.common.loadFailed') },
  );
  const call = useAiCall(lead, t('crm.call.callFailed'));
  const models = useAiCallModels();
  const [adding, setAdding] = useState(false);
  const [addedPrompt, setAddedPrompt] = useState('');
  if (!setup.data)
    return <StateView loading={setup.loading} error={setup.error} onRetry={setup.refetch} />;
  const { crmCallSetup: lines, crmAiCallOptions: options } = setup.data;
  const refused = crmProviderSetup(lines, call.refusedProvider);
  // The placed call's carrier: the one picked, else the server's default.
  const used = crmPickCallProvider(lines, call.provider || null);
  // The new prompt is read with the others, then picked.
  const added = async (id: string) => {
    await setup.refetch();
    setAddedPrompt(id);
    setAdding(false);
  };
  return (
    <YStack gap="$3">
      {call.notConfigured ? (
        <TwilioSetupNotice
          missing={refused?.missing ?? lines.missing}
          canConfigure={lines.can_configure}
          provider={call.refusedProvider}
        />
      ) : null}
      {call.error && !call.notConfigured ? (
        <AuthAlert message={call.error} testID="ai-call-error" />
      ) : null}
      {call.placed ? (
        <AiCallStage
          from={crmProviderSetup(lines, used)?.from_number ?? setup.data.crmCallFromNumber ?? ''}
          to={lead.to}
          call={call}
          realtime={crmProviderRealtimeAi(lines, used)}
        />
      ) : null}
      {!call.placed && adding ? (
        <QuickPromptAdd onAdded={added} onCancel={() => setAdding(false)} />
      ) : null}
      {!call.placed && !adding ? (
        <AiCallForm
          key={addedPrompt}
          initialPromptId={addedPrompt}
          onAddPrompt={() => setAdding(true)}
          prompts={setup.data.crmCallPrompts}
          setup={lines}
          realtimeVoices={options}
          models={models}
          starting={call.starting}
          onSubmit={call.start}
        />
      ) : null}
      {call.placed ? null : <ActiveWorkflowsInfo />}
      <DuncitButton
        label={call.ended ? t('shell.common.close') : t('shell.common.cancel')}
        onPress={onClose}
        variant="ghost"
        fullWidth
        testID="ai-call-dismiss"
      />
    </YStack>
  );
}

interface Props {
  /** Who to call; null keeps the sheet closed. */
  lead: CallLead | null;
  onClose: () => void;
}

/**
 * AI Call (the portal's dialog): pick the Static Content, the carrier, the
 * model and a voice, and the server calls the contact with the AI agent on the
 * line (in real time through Vobiz). Its status is shown until the call is over.
 */
export function AiCallSheet({ lead, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <TabSheet
      open={lead !== null}
      title={t('crm.aiCall.title', { vars: { name: lead?.leadName ?? '' } })}
      onClose={onClose}
      testID="ai-call-sheet"
    >
      {lead ? <AiCallBody lead={lead} onClose={onClose} /> : null}
    </TabSheet>
  );
}
