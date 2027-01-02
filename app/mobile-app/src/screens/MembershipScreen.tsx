import { useEffect, useState } from 'react';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { spacing } from '@duncit/auth-tokens';

import { StackScreen } from '@/components/StackScreen';
import { useLoadingRegion } from '@/components/Skeleton';
import {
  MembershipComparison,
  MembershipNotifyCard,
  MembershipPlanCards,
} from '@/components/membership';
import { MobileMembershipPricingDocument } from '@/graphql/membership';
import { graphqlRequest } from '@/services/graphql.client';
import { useMe } from '@/hooks/useMe';
import { useTranslation } from '@/hooks/useTranslation';
import { RefreshScrollView } from '@/components/PullToRefresh';

type PricingData = ResultOf<typeof MobileMembershipPricingDocument>['membershipPricing'];

/**
 * Membership — the tier cards, the full comparison table and the notify-me
 * form. RN twin of mWeb's MembershipPage (rule 27); reached only through the
 * flag-gated sidebar row.
 *
 * Every tier, price and comparison row comes from Admin > Membership, so this
 * screen never states a benefit of its own. The CTAs are disabled throughout —
 * membership is announced here, not sold.
 */
export function MembershipScreen() {
  const { t } = useTranslation();
  const { data: me } = useMe();
  const [pricing, setPricing] = useState<PricingData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const loadingRegion = useLoadingRegion();

  useEffect(() => {
    let active = true;
    graphqlRequest(MobileMembershipPricingDocument, {}, { auth: true })
      .then((data) => active && setPricing(data.membershipPricing))
      .catch(() => active && setHasError(true))
      .finally(() => active && setIsLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const plans = pricing?.plans ?? [];
  const benefits = pricing?.benefits ?? [];

  let body;
  if (hasError) {
    body = (
      <Text
        testID="membership-error"
        role="alert"
        paddingHorizontal={spacing.screen}
        fontSize={13}
        color="$danger"
      >
        {t('mweb.membership.loadError')}
      </Text>
    );
  } else if (isLoading && !pricing) {
    body = (
      <YStack
        alignItems="center"
        paddingVertical={32}
        testID="membership-loading"
        {...loadingRegion}
      >
        <Spinner size="large" />
      </YStack>
    );
  } else if (plans.length === 0) {
    body = (
      <Text
        testID="membership-empty"
        paddingHorizontal={spacing.screen}
        fontSize={13}
        color="$muted"
      >
        {t('mweb.membership.empty')}
      </Text>
    );
  } else {
    body = (
      <>
        <MembershipPlanCards plans={plans} />
        <MembershipComparison plans={plans} benefits={benefits} />
      </>
    );
  }

  return (
    <StackScreen title={t('mweb.membership.title')} testID="membership-screen">
      <RefreshScrollView flex={1} showsVerticalScrollIndicator={false}>
        <YStack gap={spacing.sectionGap} paddingTop={spacing.sm} paddingBottom={spacing.xxl}>
          <XStack paddingHorizontal={spacing.screen} alignItems="center" gap={8} flexWrap="wrap">
            <Text role="heading" fontSize={17} fontWeight="600" color="$color">
              {t('mweb.membership.heading')}
            </Text>
            {/* The calm "Coming soon" pill: green text on the tonal green fill. */}
            <XStack
              height={24}
              paddingHorizontal={spacing.sm}
              alignItems="center"
              borderRadius={999}
              backgroundColor="$primarySoft"
            >
              <Text fontSize={12} fontWeight="600" color="$accent">
                {t('mweb.membership.comingSoon')}
              </Text>
            </XStack>
          </XStack>

          {body}

          <MembershipNotifyCard email={me?.me?.email ?? ''} subscribed={!!pricing?.is_subscribed} />
        </YStack>
      </RefreshScrollView>
    </StackScreen>
  );
}
