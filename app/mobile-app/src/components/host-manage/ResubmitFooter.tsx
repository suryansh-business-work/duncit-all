import { Spinner, Text, XStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';

interface Props {
  busy: boolean;
  onCancel?: () => void;
  onSubmit: () => void;
  /** The send button's words in fast mode; the resubmit wording otherwise. */
  submitLabel?: string;
}

/** Cancel / Resubmit action row for the resubmission sheet. */
export function ResubmitFooter({ busy, onCancel, onSubmit, submitLabel }: Readonly<Props>) {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  return (
    <XStack gap={12} paddingTop={12}>
      <XStack
        testID="pod-resubmit-cancel"
        tabIndex={0}
        role="button"
        aria-label={t('mweb.common.cancel')}
        aria-disabled={busy}
        onPress={onCancel}
        flex={1}
        height={48}
        alignItems="center"
        justifyContent="center"
        borderRadius={999}
        borderWidth={1}
        borderColor="$borderColor"
        opacity={busy ? 0.6 : 1}
        pressStyle={PRESS_STYLE.control}
      >
        <Text fontSize={14} fontWeight="600" color="$color">
          Cancel
        </Text>
      </XStack>
      <XStack
        testID="pod-resubmit-save"
        tabIndex={0}
        role="button"
        aria-label={submitLabel ?? t('mweb.hostManage.resubmitRequest')}
        aria-disabled={busy}
        onPress={busy ? undefined : onSubmit}
        flex={1}
        height={48}
        alignItems="center"
        justifyContent="center"
        gap={8}
        borderRadius={999}
        backgroundColor="$primary"
        opacity={busy ? 0.7 : 1}
        pressStyle={PRESS_STYLE.solid}
      >
        {busy ? <Spinner size="small" color={onPrimary} /> : null}
        <Text fontSize={14} fontWeight="600" color="$onPrimary">
          {busy ? 'Resubmitting…' : (submitLabel ?? 'Resubmit request')}
        </Text>
      </XStack>
    </XStack>
  );
}
