import { Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  open: boolean;
  onClose: () => void;
  onHistory: () => void;
}

/** Native ALREADY_BOOKED sheet with the same copy and destination as mWeb. */
export function AlreadyBookedDialog({ open, onClose, onHistory }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <DuncitDialog
      open={open}
      onClose={onClose}
      testID="already-booked-dialog"
      title={t('mweb.checkout.alreadyBookedTitle')}
      closeLabel={t('mweb.common.close')}
      footer={
        <YStack gap={10}>
          <DuncitButton
            testID="already-booked-history"
            label={t('mweb.checkout.alreadyBookedHistory')}
            onPress={onHistory}
            fullWidth
          />
          <DuncitButton
            testID="already-booked-stay"
            label={t('mweb.checkout.alreadyBookedStay')}
            onPress={onClose}
            variant="soft"
            tone="neutral"
            fullWidth
          />
        </YStack>
      }
    >
      <Text fontSize={14} color="$muted">
        {t('mweb.checkout.alreadyBookedMessage')}
      </Text>
    </DuncitDialog>
  );
}
