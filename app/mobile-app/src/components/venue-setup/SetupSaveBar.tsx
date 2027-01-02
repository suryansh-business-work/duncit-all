import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { PrimaryButton } from '@/components/PrimaryButton';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  testID: string;
  saving: boolean;
  saved: boolean;
  error: string | null;
  /** Nothing changed since the last save — the Partner app's Save stays off too. */
  dirty: boolean;
  onSave: () => void;
}

/** A setup card's foot: what the last save said, and Save (`partners.venueSetup.*`). */
export function SetupSaveBar({ testID, saving, saved, error, dirty, onSave }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <YStack gap={spacing.sm}>
      {error ? (
        <Text role="alert" testID={`${testID}-error`} fontSize={13} color="$danger">
          {error}
        </Text>
      ) : null}
      {saved ? (
        <Text role="status" testID={`${testID}-saved`} fontSize={13} color="$success">
          {t('partners.venueSetup.saved')}
        </Text>
      ) : null}
      <PrimaryButton
        testID={`${testID}-save`}
        label={t('partners.venueSetup.save')}
        onPress={onSave}
        disabled={saving || !dirty}
        loading={saving}
      />
    </YStack>
  );
}
