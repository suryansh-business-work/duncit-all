import { MaterialIcons } from '@expo/vector-icons';
import { draftHoursLeft, type ExpiringDraft } from '@duncit/utils';
import { Text, XStack, YStack } from 'tamagui';

import { STEP_TITLES } from '@/components/create-pod';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { formatDateTime } from '@/utils/date-format';
import { SwipeToDelete } from '@/animations/SwipeToDelete';
import { PRESS_STYLE } from '@duncit/buttons-native';

export interface DraftRowData extends ExpiringDraft {
  id: string;
  pod_title: string;
  step: number;
  updated_at?: string | null;
}

interface Props {
  draft: DraftRowData;
  /** Inside the 24h deletion window: given a countdown and a warning CTA. */
  expiring: boolean;
  onContinue: (id: string) => void;
  onDelete: (id: string) => void;
}

/** One resumable draft row — the Tamagui twin of mWeb's DraftRow (rule 27). */
export function DraftRow({ draft, expiring, onContinue, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const { danger, warning } = useThemeColors();
  const step = Math.min(draft.step, STEP_TITLES.length - 1);
  const when = draft.updated_at ? formatDateTime(new Date(draft.updated_at)) : '';
  const stepLine = t('mweb.hostManage.draftStep', {
    vars: { step: step + 1, total: STEP_TITLES.length, title: String(STEP_TITLES[step]) },
  });
  const hours = draftHoursLeft(draft);
  const countdown =
    hours > 0
      ? t('mweb.hostManage.draftExpiresInHours', { vars: { hours } })
      : t('mweb.hostManage.draftExpiresWithinHour');

  return (
    <SwipeToDelete testID={`draft-swipe-${draft.id}`} onDelete={() => onDelete(draft.id)}>
      <XStack
        testID={expiring ? `draft-expiring-${draft.id}` : `draft-row-${draft.id}`}
        alignItems="center"
        gap={8}
        paddingHorizontal={16}
        paddingVertical={16}
      >
        <YStack flex={1} gap={2}>
          <Text fontSize={15} fontWeight="600" color="$color" numberOfLines={2}>
            {draft.pod_title || t('mweb.hostManage.untitledPod')}
          </Text>
          <Text fontSize={12} color="$muted">
            {[stepLine, when].filter(Boolean).join(' · ')}
          </Text>
          {expiring ? (
            <Text fontSize={13} fontWeight="700" color={warning} paddingTop={2}>
              {countdown}
            </Text>
          ) : null}
        </YStack>
        <XStack
          testID={`draft-continue-${draft.id}`}
          tabIndex={0}
          role="button"
          aria-label={t('mweb.hostManage.continueDraft')}
          onPress={() => onContinue(draft.id)}
          hitSlop={2}
          height={40}
          paddingHorizontal={20}
          alignItems="center"
          justifyContent="center"
          borderRadius={999}
          backgroundColor={expiring ? '$primary' : '$primarySoft'}
          pressStyle={PRESS_STYLE.control}
        >
          <Text fontSize={13} fontWeight="600" color={expiring ? '$onPrimary' : '$accent'}>
            {t('mweb.common.continue')}
          </Text>
        </XStack>
        <XStack
          testID={`draft-delete-${draft.id}`}
          tabIndex={0}
          role="button"
          aria-label={t('mweb.common.deleteDraft2')}
          onPress={() => onDelete(draft.id)}
          hitSlop={2}
          width={40}
          height={40}
          alignItems="center"
          justifyContent="center"
          borderRadius={20}
          pressStyle={PRESS_STYLE.inline}
        >
          <MaterialIcons name="delete-outline" size={20} color={danger} />
        </XStack>
      </XStack>
    </SwipeToDelete>
  );
}
