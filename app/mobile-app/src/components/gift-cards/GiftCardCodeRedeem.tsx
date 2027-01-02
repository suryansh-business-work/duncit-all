import { useState } from 'react';
import { Input, Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { Field } from '@/components/Field';
import { SurfaceCard } from '@/components/SurfaceCard';
import { MobileGiftCardByCodeDocument } from '@/graphql/gift-cards';
import { useFinanceCurrency } from '@/hooks/useGiftCards';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';
import { GiftCardRedeemPanel, type GiftCardByCode } from './GiftCardRedeemPanel';

/** The "Gift card code" door of the Redeem screen — code entry, the looked-up
 * card, and the conversion of its full value into Duncit Coins. RN twin of
 * mWeb's gift-card-redeem-page/GiftCodeRedeem (rule 27); the shared panel is
 * the same one the claim link opens. */
export function GiftCardCodeRedeem() {
  const { t } = useTranslation();
  const currency = useFinanceCurrency();
  const [code, setCode] = useState('');
  const [checking, setChecking] = useState(false);
  const [card, setCard] = useState<GiftCardByCode | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const codeLabel = t('mweb.giftCards.codeLabel');

  const check = async () => {
    const trimmed = code.trim();
    if (!trimmed || checking) return;
    setChecking(true);
    setLookupError(null);
    setCard(null);
    try {
      const data = await graphqlRequest(
        MobileGiftCardByCodeDocument,
        { code: trimmed },
        { auth: true },
      );
      setCard(data.giftCardByCode);
    } catch (e) {
      setLookupError(toErrorMessage(e, t('mweb.giftCards.redeemError')));
    } finally {
      setChecking(false);
    }
  };

  return (
    <YStack gap={16}>
      <SurfaceCard>
        <Field label={codeLabel} hint={t('mweb.giftCards.codeHint')} testID="gift-card-code">
          <YStack gap={12}>
            <Input
              testID="gift-card-code-input"
              value={code}
              onChangeText={(next) => setCode(next.toUpperCase())}
              placeholder={codeLabel}
              placeholderTextColor="$muted"
              autoCapitalize="characters"
              aria-label={codeLabel}
              onSubmitEditing={() => {
                check().catch(() => undefined);
              }}
            />
            <DuncitButton
              testID="gift-card-check"
              label={t('mweb.giftCards.checkCta')}
              size="lg"
              fullWidth
              disabled={!code.trim()}
              loading={checking}
              onPress={() => {
                check().catch(() => undefined);
              }}
            />
          </YStack>
        </Field>
      </SurfaceCard>
      {lookupError ? (
        <Text testID="gift-card-lookup-error" role="alert" fontSize={13} color="$danger">
          {lookupError}
        </Text>
      ) : null}
      {card ? <GiftCardRedeemPanel card={card} currency={currency} /> : null}
    </YStack>
  );
}
