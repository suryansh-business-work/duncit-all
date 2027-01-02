import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { BrandPickerChips } from '@/components/brand-studio/BrandPickerChips';
import { DeletionRefundRow } from '@/components/brand-studio/DeletionRefundRow';
import { DeskBody } from '@/components/brand-studio/DeskBody';
import { DeskPager } from '@/components/brand-studio/DeskPager';
import { DeskSearch } from '@/components/brand-studio/DeskSearch';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useBrandDeletionRefunds } from '@/hooks/useBrandDeletionRefunds';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { RiseItem } from '@/animations/RiseItem';

/**
 * Brand Studio → Deletion Refunds (/products/deletion-refunds): the buyers
 * refunded because a brand or product was deleted with "cancel all running
 * orders now and refund buyers in full" — what goes back and where each refund
 * stands. A row opens its order. Partner app twin: /ecomm-brand/deletion-refunds.
 */
export function BrandDeletionRefundsScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const desk = useBrandDeletionRefunds();
  return (
    <StackScreen
      title={t('mweb.studioOptions.deletionRefunds')}
      testID="brand-deletion-refunds-screen"
    >
      <RefreshScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          paddingBottom: 48,
        }}
      >
        <YStack gap={16}>
          <Text fontSize={13} color="$muted">
            {t('partners.deletionRefunds.intro')}
          </Text>
          <BrandPickerChips
            brands={desk.brands}
            value={desk.brandId}
            onChange={desk.selectBrand}
            testID="deletion-refunds-brand"
          />
          <DeskSearch
            value={desk.search}
            onChange={desk.setSearch}
            label={t('partners.deletionRefunds.searchPlaceholder')}
            testID="deletion-refunds-search"
          />
          <DeskBody
            isLoading={desk.isLoading}
            error={desk.error}
            isEmpty={desk.rows.length === 0}
            emptyTitle={t('partners.deletionRefunds.empty')}
            emptyIcon="currency-rupee"
            onRetry={desk.reload}
            testID="deletion-refunds"
          >
            <SurfaceCard
              testID="deletion-refunds-list"
              padding={0}
              paddingVertical={4}
              overflow="hidden"
            >
              {desk.rows.map((row, index) => (
                <RiseItem key={row.id} index={index}>
                  <YStack borderTopWidth={index === 0 ? 0 : 1} borderColor="$borderColor">
                    <DeletionRefundRow
                      row={row}
                      onOpen={() => navigation.navigate('BrandOrderDetail', { id: row.id })}
                    />
                  </YStack>
                </RiseItem>
              ))}
            </SurfaceCard>
            <DeskPager
              page={desk.page}
              pages={desk.pages}
              onPage={desk.setPage}
              testID="deletion-refunds-pager"
            />
          </DeskBody>
        </YStack>
      </RefreshScrollView>
    </StackScreen>
  );
}
