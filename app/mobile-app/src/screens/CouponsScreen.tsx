import { useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { Spinner, Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import type { WalletCoupon } from '@duncit/utils';
import { logs } from '@duncit/logs';

import { CouponCard } from '@/components/coupons/CouponCard';
import { DuncitButton } from '@/components/DuncitButton';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { useLoadingRegion } from '@/components/Skeleton';
import { StackScreen } from '@/components/StackScreen';
import { useMyCoupons } from '@/hooks/useMyCoupons';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { fireAndForget } from '@/utils/fire-and-forget';
import { RiseItem } from '@/animations/RiseItem';

/** How long the "copied" line stays up before it stops being news. */
const NOTICE_MS = 3000;

/** Coupons: the running offers on top, then every other code the member can use. mWeb twin: pages/coupons-page. */
export function CouponsScreen() {
  const { t } = useTranslation();
  // A tapped offer notification names its code (`coupons?code=…`).
  const { params } = useRoute<RouteProp<RootStackParamList, 'Coupons'>>();
  const { running, others, loading, error, refetch } = useMyCoupons(params?.code);
  const loadingRegion = useLoadingRegion();
  const [notice, setNotice] = useState<string | null>(null);
  const count = running.length + others.length;

  const flash = (message: string) => {
    setNotice(message);
    globalThis.setTimeout(() => setNotice(null), NOTICE_MS);
  };

  const onCopy = (code: string) => {
    Clipboard.setStringAsync(code)
      .then(() => flash(t('mweb.coupons.copied', { vars: { code } })))
      .catch((err: unknown) => {
        logs.mobileApp.warn('coupons', 'copy', { error: err });
        flash(t('mweb.coupons.copyFailed'));
      });
  };

  const section = (testID: string, heading: string, coupons: WalletCoupon[]) =>
    coupons.length > 0 ? (
      <YStack testID={testID} gap={spacing.cardGap}>
        <Text role="heading" fontSize={17} fontWeight="600" color="$color">
          {heading}
        </Text>
        {coupons.map((coupon, index) => (
          <RiseItem key={coupon.id} index={index}>
            <CouponCard coupon={coupon} onCopy={onCopy} />
          </RiseItem>
        ))}
      </YStack>
    ) : null;

  return (
    <StackScreen title={t('mweb.coupons.title')} testID="coupons-screen">
      <RefreshScrollView showsVerticalScrollIndicator={false}>
        <YStack
          gap={spacing.sectionGap}
          paddingVertical={16}
          paddingHorizontal={spacing.screen}
          paddingBottom={48}
        >
          {loading ? (
            <Spinner testID="coupons-loading" color="$primary" {...loadingRegion} />
          ) : null}
          {error ? (
            <YStack testID="coupons-error" gap={8} alignItems="center">
              <Text role="alert" fontSize={14} color="$danger" textAlign="center">
                {t('mweb.coupons.loadError')}
              </Text>
              <DuncitButton
                testID="coupons-retry"
                label={t('mweb.coupons.retry')}
                variant="soft"
                tone="neutral"
                onPress={() => fireAndForget(refetch())}
              />
            </YStack>
          ) : null}
          {notice ? (
            <Text
              testID="coupons-notice"
              role="status"
              aria-live="polite"
              fontSize={13}
              fontWeight="600"
              color="$accent"
              textAlign="center"
            >
              {notice}
            </Text>
          ) : null}
          {!loading && !error && count === 0 ? (
            <Text
              testID="coupons-empty"
              fontSize={14}
              color="$muted"
              textAlign="center"
              paddingVertical={16}
            >
              {t('mweb.coupons.empty')}
            </Text>
          ) : null}
          {section('coupons-running', t('mweb.coupons.running'), running)}
          {section('coupons-yours', t('mweb.coupons.yours'), others)}
          {count > 0 ? (
            <Text fontSize={12} color="$muted" textAlign="center">
              {t('mweb.coupons.howToUse')}
            </Text>
          ) : null}
        </YStack>
      </RefreshScrollView>
    </StackScreen>
  );
}
