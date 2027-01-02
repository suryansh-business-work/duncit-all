import { useState } from 'react';
import { YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import {
  GiftCardCodeRedeem,
  GiftCardHowItWorks,
  GiftCardPhysicalRedeem,
} from '@/components/gift-cards';
import { PillTabs, type PillTab } from '@/components/PillTabs';
import { StackScreen } from '@/components/StackScreen';
import { useTranslation } from '@/hooks/useTranslation';
import { RefreshScrollView } from '@/components/PullToRefresh';

type RedeemMode = 'code' | 'physical';

const MODES: readonly PillTab<RedeemMode>[] = [
  { key: 'code', labelKey: 'mweb.giftCards.redeemModeCode' },
  { key: 'physical', labelKey: 'mweb.giftCards.redeemModePhysical' },
];

/** Redeem a gift card — the emailed/linked code, or a printed card's number and
 * scratch-panel passcode; either way the full value lands in Duncit Coins. RN
 * twin of mWeb's /gift-cards/redeem (rule 27), whose two tabs these are. */
export function GiftCardRedeemScreen() {
  const { t } = useTranslation();
  const [mode, setMode] = useState<RedeemMode>('code');
  return (
    <StackScreen title={t('mweb.giftCards.redeemTitle')} testID="gift-card-redeem-screen">
      <RefreshScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <YStack gap={16} paddingVertical={16} paddingHorizontal={spacing.screen} paddingBottom={48}>
          <PillTabs
            underline
            tabs={MODES}
            value={mode}
            onChange={setMode}
            ariaLabel={t('mweb.giftCards.redeemModeLabel')}
            testIDPrefix="gift-card-redeem-tab"
          />
          {mode === 'physical' ? <GiftCardPhysicalRedeem /> : <GiftCardCodeRedeem />}
          <GiftCardHowItWorks />
        </YStack>
      </RefreshScrollView>
    </StackScreen>
  );
}
