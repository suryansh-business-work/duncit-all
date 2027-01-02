import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { MarketingConsentRow, PushOffNotice } from '@/components/comm-preference';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { DetailSkeleton } from '@/components/Skeleton';
import { StackScreen } from '@/components/StackScreen';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useMarketingConsents } from '@/hooks/useMarketingConsents';
import { useTranslation } from '@/hooks/useTranslation';

/** Offers and news — a yes or no to marketing on each channel, apart from booking updates. RN twin of mWeb's MarketingPreferencePage. */
export function MarketingPreferenceScreen() {
  const { t } = useTranslation();
  const { consents, isLoading, saveFailed, busy, answer } = useMarketingConsents();

  const body = consents ? (
    <RefreshScrollView
      flex={1}
      contentContainerStyle={{
        padding: 16,
        paddingHorizontal: spacing.screen,
        gap: 16,
        paddingBottom: 32,
      }}
    >
      <Text fontSize={14} color="$muted">
        {t('privacy.marketing.subtitle')}
      </Text>
      {saveFailed ? (
        <Text testID="marketing-preference-save-error" role="alert" fontSize={14} color="$danger">
          {t('privacy.marketing.saveFailed')}
        </Text>
      ) : null}
      <SurfaceCard>
        {consents.map((row, index) => (
          <YStack key={row.channel}>
            {index > 0 ? <YStack height={1} backgroundColor="$borderColor" /> : null}
            <MarketingConsentRow
              row={row}
              locked={busy !== null}
              busy={busy === row.channel}
              onAnswer={answer}
            />
          </YStack>
        ))}
      </SurfaceCard>
      <PushOffNotice />
      <Text fontSize={14} color="$muted" paddingHorizontal={8}>
        {t('privacy.marketing.always')}
      </Text>
    </RefreshScrollView>
  ) : (
    <YStack
      flex={1}
      alignItems="center"
      justifyContent="center"
      padding={24}
      paddingHorizontal={spacing.screen}
    >
      <Text testID="marketing-preference-error" role="alert" color="$muted">
        {t('privacy.marketing.loadFailed')}
      </Text>
    </YStack>
  );

  return (
    <StackScreen title={t('privacy.marketing.title')} testID="marketing-preference-screen">
      {isLoading ? <DetailSkeleton testID="marketing-preference-loading" /> : body}
    </StackScreen>
  );
}
