import { POD_SCAN_LEAD_MINUTES } from '@duncit/utils';
import { Text, XStack, YStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { ActionTile } from './ActionTile';
import type { PodActionsSheetProps } from './types';

/** Why a greyed tile cannot be pressed, said under the tiles. */
function TileNote({ testID, text }: Readonly<{ testID: string; text: string }>) {
  return (
    <Text testID={testID} fontSize={13} color="$muted">
      {text}
    </Text>
  );
}

/** The four things a host reaches for most: scan, attendance, chat and edit. */
export function PodActionTiles({
  venueRejected,
  scanWindow,
  canAmend,
  onScan,
  onSeeAttendance,
  onChatWithVenue,
  onEdit,
}: Readonly<PodActionsSheetProps>) {
  const { t } = useTranslation();
  const { color: ink, primary, success } = useThemeColors();
  const showAttendeeActions = !venueRejected;
  const canScan = scanWindow === 'OPEN';
  // Only shown while the tile is inert, so "not yet" or else "too late".
  const scanReason =
    scanWindow === 'NOT_OPEN'
      ? t('mweb.hostPodActions.scanNotOpen', { vars: { minutes: POD_SCAN_LEAD_MINUTES } })
      : t('mweb.hostPodActions.scanClosed');

  return (
    <YStack gap={8}>
      <XStack flexWrap="wrap" gap={8}>
        {showAttendeeActions ? (
          <ActionTile
            testID="pod-action-scan"
            icon="qr-code-scanner"
            label={t('mweb.hostManage.scanAttendeeEventTickets')}
            tint={primary}
            disabled={!canScan}
            onPress={onScan}
          />
        ) : null}
        {showAttendeeActions ? (
          <ActionTile
            testID="pod-action-attendance"
            icon="fact-check"
            label={t('mweb.attendance.menuItem')}
            tint={success}
            onPress={onSeeAttendance}
          />
        ) : null}
        {onChatWithVenue ? (
          <ActionTile
            testID="pod-action-venue-chat"
            icon="chat-bubble-outline"
            label={t('mweb.venueChat.chatWithVenue')}
            tint={primary}
            onPress={onChatWithVenue}
          />
        ) : null}
        <ActionTile
          testID="pod-action-edit"
          icon="edit"
          label={t('mweb.hostManage.editPod')}
          tint={ink}
          disabled={!canAmend}
          onPress={onEdit}
        />
      </XStack>
      {showAttendeeActions && !canScan ? (
        <TileNote testID="pod-action-scan-why" text={scanReason} />
      ) : null}
      {canAmend ? null : (
        <TileNote testID="pod-action-edit-why" text={t('mweb.hostPodActions.amendClosed')} />
      )}
    </YStack>
  );
}
