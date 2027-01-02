import { XStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';

/** "Remove synced contacts", centred under the list. */
export function ContactsClearButton({ onPress }: Readonly<{ onPress: () => void }>) {
  const { t } = useTranslation();
  return (
    <XStack justifyContent="center" paddingTop={16}>
      <DuncitButton
        testID="contacts-clear"
        label={t('mweb.contacts.clear')}
        variant="ghost"
        tone="danger"
        onPress={onPress}
      />
    </XStack>
  );
}
