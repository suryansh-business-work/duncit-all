import { POD_COMPLETE_LEAD_MINUTES } from '@duncit/utils';
import { YStack } from 'tamagui';

import { ActionRow } from '@/components/host-manage/ActionRow';
import { GatedActionRow } from '@/components/host-manage/GatedActionRow';
import { RowGroup } from '@/components/host-manage/RowGroup';
import { DuncitDialog } from '@/components/DuncitDialog';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { PodActionFolds } from './PodActionFolds';
import { PodActionTiles } from './PodActionTiles';
import type { PodActionsSheetProps } from './types';

/** Every per-pod action in one sheet, opened from the row's overflow button —
 * the Tamagui twin of mWeb's HostPodActionsSheet (rule 27). The everyday four
 * are tiles; the links and the rarer actions are folded away below. */
export function PodActionsSheet(props: Readonly<PodActionsSheetProps>) {
  const { open, podTitle, venueRejected, canComplete, onClose } = props;
  const { t } = useTranslation();
  const { primary, success, warning } = useThemeColors();

  return (
    <DuncitDialog
      open={open}
      onClose={onClose}
      testID="pod-actions-sheet"
      title={podTitle}
      closeLabel="Close"
    >
      <YStack gap={12}>
        <PodActionTiles {...props} />
        <RowGroup>
          <ActionRow
            testID="pod-action-challenges"
            icon="emoji-events"
            label={t('mweb.challenge.menuItem')}
            tint={primary}
            onPress={props.onChallenges}
          />
          <ActionRow
            testID="pod-action-slot-request"
            icon="pending-actions"
            label={t('mweb.podPending.menuItem')}
            tint={warning}
            onPress={props.onSlotRequest}
          />
          {/* Inert until shortly before the end, saying when it opens — the
              same greyed row mWeb shows (rule 27). */}
          {venueRejected ? null : (
            <GatedActionRow
              testID="pod-action-complete"
              icon="task-alt"
              label={t('mweb.hostManage.completePod')}
              tint={success}
              enabled={canComplete}
              reason={t('mweb.hostPodActions.completeNotOpen', {
                vars: { minutes: POD_COMPLETE_LEAD_MINUTES },
              })}
              onPress={props.onComplete}
            />
          )}
        </RowGroup>
        <YStack>
          <PodActionFolds {...props} />
        </YStack>
      </YStack>
    </DuncitDialog>
  );
}
