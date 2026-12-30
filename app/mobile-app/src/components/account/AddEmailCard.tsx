import { Text } from 'tamagui';

import { AddContactButton } from '@/components/contact-change/AddContactButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useTranslation } from '@/hooks/useTranslation';

/**
 * Where an account with no email address (it joined with a number) adds one.
 * The code that proves it verifies it too. mWeb twin: AddEmailPrompt.
 */
export function AddEmailCard({ onAdded }: Readonly<{ onAdded: () => void }>) {
  const { t } = useTranslation();

  return (
    <SurfaceCard testID="email-verification" gap={12}>
      <Text fontSize={14} color="$muted">
        {t('mweb.profile.addEmailHint')}
      </Text>
      <AddContactButton
        testID="email-verification-add"
        channel="EMAIL"
        variant="outline"
        label={t('mweb.profile.addEmail')}
        onAdded={onAdded}
      />
    </SurfaceCard>
  );
}
