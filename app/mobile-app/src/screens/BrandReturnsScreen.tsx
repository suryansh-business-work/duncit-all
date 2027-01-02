import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { ReturnDetailSheet } from '@/components/brand-returns/ReturnDetailSheet';
import { ReturnRow } from '@/components/brand-returns/ReturnRow';
import { DeskBody } from '@/components/brand-studio/DeskBody';
import { DeskNotice } from '@/components/brand-studio/DeskNotice';
import { DeskPager } from '@/components/brand-studio/DeskPager';
import { DeskSearch } from '@/components/brand-studio/DeskSearch';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useBrandReturns } from '@/hooks/useBrandReturns';
import { useTranslation } from '@/hooks/useTranslation';
import { RiseItem } from '@/animations/RiseItem';

/**
 * Brand Studio → Product Returns (/products/returns): the returns buyers raised
 * on the partner's brands, newest first. A return opens in a sheet to approve
 * or reject it, follow the pickup and refund the buyer once the goods are back.
 * Partner app twin: /ecomm-brand/returns.
 */
export function BrandReturnsScreen() {
  const { t } = useTranslation();
  const desk = useBrandReturns();
  const { selected } = desk;
  return (
    <StackScreen title={t('mweb.studioOptions.productReturns')} testID="brand-returns-screen">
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
            {t('partners.returns.intro')}
          </Text>
          <DeskSearch
            value={desk.search}
            onChange={desk.setSearch}
            label={t('partners.returns.searchPlaceholder')}
            testID="brand-returns-search"
          />
          {selected ? null : <DeskNotice notice={desk.notice} testID="brand-returns-notice" />}
          <DeskBody
            isLoading={desk.isLoading}
            error={desk.error}
            isEmpty={desk.rows.length === 0}
            emptyTitle={t('partners.returns.empty')}
            emptyIcon="assignment-return"
            onRetry={desk.reload}
            testID="brand-returns"
          >
            <SurfaceCard
              testID="brand-returns-list"
              padding={0}
              paddingVertical={4}
              overflow="hidden"
            >
              {desk.rows.map((row, index) => (
                <RiseItem key={row.id} index={index}>
                  <YStack borderTopWidth={index === 0 ? 0 : 1} borderColor="$borderColor">
                    <ReturnRow row={row} onOpen={() => desk.open(row)} />
                  </YStack>
                </RiseItem>
              ))}
            </SurfaceCard>
            <DeskPager
              page={desk.page}
              pages={desk.pages}
              onPage={desk.setPage}
              testID="brand-returns-pager"
            />
          </DeskBody>
        </YStack>
      </RefreshScrollView>
      {selected ? (
        <ReturnDetailSheet
          row={selected}
          busy={desk.busy}
          notice={desk.notice}
          onClose={desk.close}
          onDecide={(decision, values) => desk.decide(decision, selected.id, values)}
          onStep={(step) => desk.step(step, selected.id)}
        />
      ) : null}
    </StackScreen>
  );
}
