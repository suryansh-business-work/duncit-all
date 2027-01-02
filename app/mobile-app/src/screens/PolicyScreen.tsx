import { SafeAreaView } from 'react-native-safe-area-context';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { PageRise } from '@/animations/PageRise';
import { usePolicy } from '@/hooks/usePolicies';
import { useGoBack } from '@/hooks/useGoBack';
import { usePolicyPdf } from '@/hooks/usePolicyPdf';
import { AppBackground } from '@/components/AppBackground';
import { useLoadingRegion } from '@/components/Skeleton';
import { useThemeColors } from '@/hooks/useThemeColors';
import type { RootStackParamList } from '@/navigation/types';
import { toErrorMessage } from '@/utils/errors';
import { stripHtml } from '@/utils/html';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { RefreshScrollView } from '@/components/PullToRefresh';

/** Reader for a single public policy, opened from the sidebar's Policies group. */
export function PolicyScreen() {
  const { t } = useTranslation();
  const goBack = useGoBack();
  const route = useRoute<RouteProp<RootStackParamList, 'Policy'>>();
  const slug = route.params?.slug ?? '';
  const { data, isLoading, error } = usePolicy(slug);
  const { download, busy } = usePolicyPdf();
  const { color: ink } = useThemeColors();
  const loadingRegion = useLoadingRegion();
  const policy = data?.policyBySlug;

  const body = error ? (
    <Text
      testID="policy-error"
      role="alert"
      paddingHorizontal={spacing.screen}
      paddingVertical={32}
      color="$danger"
    >
      {toErrorMessage(error)}
    </Text>
  ) : (
    <RefreshScrollView
      contentContainerStyle={{ paddingHorizontal: spacing.screen, paddingBottom: 40 }}
    >
      <Text fontSize={15} lineHeight={24} color="$color">
        {stripHtml(policy?.content) || 'This policy has no content yet.'}
      </Text>
    </RefreshScrollView>
  );

  return (
    <YStack flex={1} testID="policy-screen">
      <AppBackground />
      {/* Pushed screen with no floating tab bar, so it owns both edges — the
          tail of a long policy body would otherwise sit under the Android
          navigation bar. */}
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1 }}>
        <XStack alignItems="center" gap={12} paddingHorizontal={spacing.screen} paddingVertical={8}>
          <XStack
            testID="policy-back"
            role="button"
            aria-label={t('mweb.common.goBack')}
            tabIndex={0}
            hitSlop={2}
            onPress={goBack}
            width={40}
            height={40}
            alignItems="center"
            justifyContent="center"
            borderRadius={20}
            backgroundColor="$surface"
            pressStyle={PRESS_STYLE.control}
          >
            <MaterialIcons name="arrow-back" size={22} color={ink} />
          </XStack>
          <Text
            testID="policy-title"
            role="heading"
            numberOfLines={1}
            flex={1}
            fontSize={17}
            fontWeight="600"
            color="$color"
            textAlign="center"
          >
            {policy?.title ?? 'Policy'}
          </Text>
          <XStack
            testID="policy-pdf"
            role="button"
            aria-label={t('mweb.policy.downloadPdf')}
            aria-busy={busy}
            tabIndex={0}
            hitSlop={2}
            onPress={() => {
              if (!busy) download(slug).catch(() => undefined);
            }}
            width={40}
            height={40}
            alignItems="center"
            justifyContent="center"
            borderRadius={20}
            backgroundColor="$surface"
            opacity={busy ? 0.5 : 1}
            pressStyle={PRESS_STYLE.control}
          >
            <MaterialIcons name="picture-as-pdf" size={22} color={ink} />
          </XStack>
        </XStack>

        <PageRise>
          {isLoading ? (
            <YStack flex={1} alignItems="center" justifyContent="center">
              <Spinner testID="policy-loading" color="$primary" {...loadingRegion} />
            </YStack>
          ) : (
            body
          )}
        </PageRise>
      </SafeAreaView>
    </YStack>
  );
}
