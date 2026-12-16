import { MaterialIcons } from '@expo/vector-icons';
import { Separator, Text, YStack, useTheme } from 'tamagui';
import {
  crmCallMotion,
  crmCallStatusView,
  crmFormatDuration,
  crmProviderSupportsHold,
} from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { SURFACE } from '@/components/surface';
import { ToneChip } from '@/components/ToneChip';
import { carrierView, type CallSetup, type ControlAction } from '@/features/calls/callLine';
import type { CallLine } from '@/features/calls/useCallLine';
import { useCallClock } from '@/features/calls/useCallClock';
import { useTranslation } from '@/hooks/useTranslation';
import { AuthAlert } from '@/screens/auth/AuthAlert';
import { CallControls } from './CallControls';
import { CallMotion } from './CallMotion';
import { CallTranscript } from './CallTranscript';
import { RecordingIndicator } from './RecordingIndicator';
import { InAppCallExtras } from './voip/InAppCallExtras';

const SCOPE = 'crm-app/LiveCallSection';

/**
 * During and after the call — the portal's live panel: Call from → Call to
 * with the status, the duration, Mute / Hold / End and the transcript. Once
 * it ends, where everything was saved and Call again.
 */
export function LiveCallSection({
  call,
  setup,
  to,
}: Readonly<{ call: CallLine; setup: CallSetup | null; to: string }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const seconds = useCallClock(call.answeredAt, call.live, call.endedAt);
  const view = crmCallStatusView(call.status, call.onHold, call.phase, call.direction);
  const motion = crmCallMotion(call.status, call.phase);
  const talking = motion === 'talking';
  // The carrier the call went through: its numbers, recording and controls.
  const carrier = carrierView(setup, call.provider ?? setup?.provider ?? null);
  // The carrier records from the moment both people are on the line, until the call ends.
  const recording = call.live && talking && !!carrier?.recording_enabled;
  // A call coming in runs from the contact to our line.
  const incoming = call.direction === 'INBOUND';
  const ourNumber = carrier?.from_number ?? '';
  const control = (action: ControlAction) =>
    fireAndForget(call.control(action), logs.crmApp, SCOPE, action);
  // Talked from the app there is no hold, but the app mutes its own microphone.
  const holdAvailable = crmProviderSupportsHold(setup, carrier?.provider) && !call.inApp;

  return (
    <YStack gap="$3">
      {call.error ? <AuthAlert message={call.error} testID="call-error" /> : null}
      <InAppCallExtras call={call} />
      {call.live && call.connectionLost ? (
        <Text color="$muted" aria-live="polite" testID="call-connection-lost">
          {t('crm.call.connectionLost')}
        </Text>
      ) : null}
      <YStack {...SURFACE} alignItems="center" gap="$2" testID="call-stage">
        <CallMotion motion={motion} />
        <Text color="$muted" fontSize="$2">
          {incoming ? to : ourNumber}
        </Text>
        <MaterialIcons
          name="south"
          size={18}
          color={theme.muted?.val}
          accessibilityElementsHidden
        />
        <Text fontWeight="700" fontSize="$6">
          {incoming ? ourNumber : to}
        </Text>
        <ToneChip label={t(view.labelKey)} tone={view.tone} testID="call-status" />
        {incoming && motion === 'ringing' ? (
          <Text color="$muted" textAlign="center" testID="call-incoming-note">
            {t('crm.call.incomingNote')}
          </Text>
        ) : null}
        {recording ? <RecordingIndicator /> : null}
        <Text color="$muted" testID="call-duration">
          {`${t('crm.call.duration')} ${crmFormatDuration(seconds)}`}
        </Text>
      </YStack>
      {call.live ? (
        <CallControls
          muted={call.muted}
          onHold={call.onHold}
          connected={talking}
          busy={call.busy}
          onControl={control}
          holdAvailable={holdAvailable}
          muteAvailable={holdAvailable || call.inApp}
        />
      ) : (
        <YStack gap="$2">
          <Text color="$muted">{t('crm.call.endedNote')}</Text>
          <DuncitButton
            label={t('crm.call.callAgain')}
            onPress={() => fireAndForget(call.start(), logs.crmApp, SCOPE, 'callAgain')}
            variant="outline"
            icon={<MaterialIcons name="replay" size={20} color={theme.accentText?.val} />}
            fullWidth
            testID="call-again"
          />
        </YStack>
      )}
      <Separator borderColor="$borderColor" />
      <CallTranscript segments={call.segments} enabled={carrier?.live_transcription ?? true} />
    </YStack>
  );
}
