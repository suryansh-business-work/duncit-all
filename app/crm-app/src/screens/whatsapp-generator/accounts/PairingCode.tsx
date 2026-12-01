import { useState } from 'react';
import { Text, YStack } from 'tamagui';

import { RADII } from '@/constants/design';
import { useWaAction } from '@/features/wa/useWaAction';
import { WaPairingForm, type WaPairingValues } from '@/forms/wa-pairing';
import { CrmAppWhatsappPairingCodeDocument } from '@/graphql/whatsappGenerator';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';

/** Linking with a code: type the number, then enter the code WhatsApp gives on the phone. */
export function PairingCode({ accountId }: Readonly<{ accountId: string }>) {
  const { t } = useTranslation();
  const { run, busy, error } = useWaAction('WaPairingCode');
  const [code, setCode] = useState<string | null>(null);
  const submit = async ({ phone }: WaPairingValues) => {
    setCode(null);
    await run('pairingCode', async () => {
      const { waPairingCode } = await gqlRequest(CrmAppWhatsappPairingCodeDocument, {
        phone,
        account_id: accountId,
      });
      setCode(waPairingCode);
    });
  };

  return (
    <YStack gap="$3">
      <WaPairingForm
        submitting={busy !== null}
        error={error}
        hasCode={code !== null}
        onSubmit={submit}
      />
      {code ? (
        <YStack
          role="status"
          aria-live="polite"
          gap="$2"
          padding="$3"
          borderRadius={RADII.sm}
          backgroundColor="$infoSoft"
        >
          <Text color="$info">{t('crmWaGen.accounts.codeIntro')}</Text>
          <Text
            selectable
            color="$info"
            fontSize="$9"
            fontWeight="800"
            letterSpacing={4}
            testID="wa-pairing-code"
          >
            {code}
          </Text>
        </YStack>
      ) : null}
    </YStack>
  );
}
