import { XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  /** Omitted on a first page: there is nothing to go back to. */
  onBack?: () => void;
  backTestID: string;
  label: string;
  onPress: () => void;
  busy: boolean;
}

/** A survey step's buttons: Back soft and narrow, the step's action wide. */
export function SurveyStepButtons({ onBack, backTestID, label, onPress, busy }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <XStack gap={12}>
      {onBack ? (
        <YStack flex={1}>
          <DuncitButton
            testID={backTestID}
            label={t('mweb.common.back')}
            variant="soft"
            tone="neutral"
            size="lg"
            fullWidth
            disabled={busy}
            onPress={onBack}
          />
        </YStack>
      ) : null}
      <YStack flex={2}>
        <DuncitButton
          testID="primary-action"
          label={label}
          size="lg"
          fullWidth
          disabled={busy}
          onPress={onPress}
        />
      </YStack>
    </XStack>
  );
}
