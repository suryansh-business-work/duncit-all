import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { crmCallNumber, crmCallStatusView } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { StateView } from '@/components/StateView';
import { SURFACE } from '@/components/surface';
import { ToneChip } from '@/components/ToneChip';
import type { CallLead } from '@/features/calls/callLine';
import { useAiCall, type AiCall } from '@/features/calls/useAiCall';
import { AiCallForm } from '@/forms/ai-call';
import { CrmAppAiCallSetupDocument } from '@/graphql/call';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { AuthAlert } from '@/screens/auth/AuthAlert';
import { TabSheet } from '@/screens/lead/tabs/TabSheet';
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

/** The call while the agent talks: from → to, the AI badge and Twilio's own status. */
function AiCallStage({ from, to, call }: Readonly<{ from: string; to: string; call: AiCall }>) {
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
      <ToneChip label={t('crm.aiCall.badge')} tone="info" />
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
  if (!setup.data)
    return <StateView loading={setup.loading} error={setup.error} onRetry={setup.refetch} />;
  return (
    <YStack gap="$3">
      {call.notConfigured ? (
        <TwilioSetupNotice
          missing={setup.data.crmCallSetup.missing}
          canConfigure={setup.data.crmCallSetup.can_configure}
        />
      ) : null}
      {call.error && !call.notConfigured ? (
        <AuthAlert message={call.error} testID="ai-call-error" />
      ) : null}
      {call.placed ? (
        <AiCallStage from={setup.data.crmCallFromNumber ?? ''} to={lead.to} call={call} />
      ) : (
        <AiCallForm
          prompts={setup.data.crmCallPrompts}
          starting={call.starting}
          onSubmit={call.start}
        />
      )}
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
 * AI Call (the portal's dialog): pick the Static Content and a voice, and the
 * server calls the contact with the AI agent on the line. Its status is shown
 * until the call is over.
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
