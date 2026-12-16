import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import {
  crmCallStatusView,
  crmFormatDuration,
  crmProviderSupportsHold,
  type CrmCallProvider,
} from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { ToneChip } from '@/components/ToneChip';
import { MOBILE } from '@/constants/design';
import { isLiveCall, type CallLead, type ControlAction } from '@/features/calls/callLine';
import { useCallStore } from '@/features/calls/callStore';
import { useCallClock } from '@/features/calls/useCallClock';
import { CrmAppCallSetupDocument } from '@/graphql/call';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { navigationRef } from '@/navigation/navigationRef';

const SCOPE = 'crm-app/MinimizedCallBar';

/** Back to the call's own screen, over whatever is open. */
function openCall(lead: CallLead) {
  if (!navigationRef.isReady()) return;
  navigationRef.navigate('Call', {
    kind: lead.kind,
    id: lead.leadId,
    to: lead.to,
    leadName: lead.leadName,
    contactName: lead.contactName,
  });
}

interface ControlProps {
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  danger?: boolean;
  disabled?: boolean;
  onPress: () => void;
  testID: string;
}

/** One round control of the bar, a full touch target across. */
function Control(props: Readonly<ControlProps>) {
  const { icon, label, danger, disabled = false, onPress, testID } = props;
  const theme = useTheme();
  return (
    <XStack
      role="button"
      aria-label={label}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={disabled ? undefined : onPress}
      width={MOBILE.touch}
      height={MOBILE.touch}
      borderRadius={MOBILE.touch / 2}
      alignItems="center"
      justifyContent="center"
      backgroundColor={danger ? '$danger' : '$soft'}
      opacity={disabled ? 0.4 : 1}
      testID={testID}
    >
      <MaterialIcons
        name={icon}
        size={MOBILE.icon}
        color={danger ? theme.onDanger?.val : theme.accentText?.val}
      />
    </XStack>
  );
}

/** Who the call is with, its status and duration; a tap goes back to the call. */
function CallSummary({ lead, live }: Readonly<{ lead: CallLead; live: boolean }>) {
  const { t } = useTranslation();
  const call = useCallStore();
  const seconds = useCallClock(call.answeredAt, live, call.endedAt);
  const view = crmCallStatusView(call.status, call.onHold, call.phase, call.direction);
  const duration = crmFormatDuration(seconds);
  return (
    <YStack
      flex={1}
      role="button"
      aria-label={t('crmApp.call.returnTo', { vars: { name: lead.leadName } })}
      minHeight={MOBILE.touch}
      justifyContent="center"
      gap="$1"
      pressStyle={{ backgroundColor: '$hover' }}
      onPress={() => openCall(lead)}
      testID="call-bar-open"
    >
      <Text fontWeight="700" numberOfLines={1}>
        {lead.leadName}
      </Text>
      <XStack gap="$2" alignItems="center" flexWrap="wrap">
        <YStack role="status" aria-live="polite">
          <ToneChip label={t(view.labelKey)} tone={view.tone} testID="call-bar-status" />
        </YStack>
        <Text
          fontWeight="700"
          aria-label={`${t('crm.call.duration')} ${duration}`}
          testID="call-bar-duration"
        >
          {duration}
        </Text>
      </XStack>
      {call.error ? (
        <Text color="$danger" fontSize="$2" role="alert" testID="call-bar-error">
          {call.error}
        </Text>
      ) : null}
    </YStack>
  );
}

/**
 * Whether the minimised call can be muted. A call placed through a named
 * carrier asks that carrier's setup (Vobiz bridges directly and cannot), and
 * offers Mute only once it knows; a call from before carriers always could.
 */
function useCanMute(live: boolean, provider: CrmCallProvider | null): boolean {
  const { data } = useGqlQuery(CrmAppCallSetupDocument, {}, { skip: !live || !provider });
  if (!provider) return true;
  return data !== null && crmProviderSupportsHold(data.crmCallSetup, provider);
}

/**
 * What a minimised call keeps on show (the portal's bar): who it is with, its
 * status and duration, Mute (where the carrier can) and End; tap it to go back
 * to the call. A call that ended, or could not be placed, while minimised says
 * so until it is closed.
 */
export function MinimizedCallBar({ lead }: Readonly<{ lead: CallLead }>) {
  const { t } = useTranslation();
  const call = useCallStore();
  const live = isLiveCall(call);
  const locked = call.busy !== null;
  // Talked from the app, it mutes its own microphone whatever the carrier.
  const canMute = useCanMute(live, call.provider) || call.inApp;
  const control = (action: ControlAction) =>
    fireAndForget(call.control(action, t('crm.call.callFailed')), logs.crmApp, SCOPE, action);
  return (
    <XStack
      borderTopWidth={1}
      borderColor="$borderColor"
      paddingHorizontal="$3"
      paddingVertical="$2"
      gap="$2"
      alignItems="center"
      testID="call-window-minimized"
    >
      <CallSummary lead={lead} live={live} />
      {live ? (
        <>
          {canMute ? (
            <Control
              icon={call.muted ? 'mic-off' : 'mic'}
              label={call.muted ? t('crm.call.unmute') : t('crm.call.mute')}
              disabled={call.status !== 'IN_PROGRESS' || locked}
              onPress={() => control(call.muted ? 'UNMUTE' : 'MUTE')}
              testID="call-bar-mute"
            />
          ) : null}
          <Control
            icon="call-end"
            label={call.busy === 'END' ? t('crm.call.ending') : t('crm.call.endCall')}
            danger
            disabled={locked}
            onPress={() => control('END')}
            testID="call-bar-end"
          />
        </>
      ) : null}
      {live || call.starting ? null : (
        <Control
          icon="close"
          label={t('shell.common.close')}
          onPress={call.dismiss}
          testID="call-bar-close"
        />
      )}
    </XStack>
  );
}
