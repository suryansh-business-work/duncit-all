import { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { RiseItem } from '@/animations/RiseItem';
import { BrandActionsSheet } from '@/components/brand-list/BrandActionsSheet';
import { BrandConfirmDialog } from '@/components/brand-list/BrandConfirmDialog';
import { BrandRow } from '@/components/brand-list/BrandRow';
import { DeletionRequestSheet } from '@/components/brand-list/DeletionRequestSheet';
import { openBrandPage } from '@/components/brand-list/brand-pages';
import {
  brandActionItems,
  pendingChange,
  type BrandActionKey,
  type PendingBrandChange,
} from '@/components/brand-list/brand-actions';
import { DeskBody } from '@/components/brand-studio/DeskBody';
import { DeskNotice } from '@/components/brand-studio/DeskNotice';
import { DeskPager } from '@/components/brand-studio/DeskPager';
import { DeskPrimaryAction } from '@/components/brand-studio/DeskPrimaryAction';
import { DeskSearch } from '@/components/brand-studio/DeskSearch';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { SurfaceCard } from '@/components/SurfaceCard';
import { EcommBrandStatus } from '@/generated/graphql/graphql';
import type { BrandDeletionTarget } from '@/hooks/useCatalogDeletionRequest';
import { useBrandList, type BrandListRow } from '@/hooks/useBrandList';
import { useMeasuredHeight } from '@/hooks/useMeasuredHeight';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

/**
 * Brand Studio → Your Brands (/products/brands): the partner's own brands with
 * their status, setup progress and integrations, and what can be done with
 * each — details, setup, products, pickup addresses, pausing, deleting (a LIVE
 * brand by request) and withdrawing a deletion request. Partner app twin:
 * /ecomm-brand.
 */
export function BrandListScreen() {
  const { t } = useTranslation();
  const barRoom = useMeasuredHeight();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const desk = useBrandList();
  const [menuFor, setMenuFor] = useState<BrandListRow | null>(null);
  const [pending, setPending] = useState<PendingBrandChange | null>(null);
  const [deletion, setDeletion] = useState<BrandDeletionTarget | null>(null);

  const pick = (brand: BrandListRow, key: BrandActionKey) => {
    setMenuFor(null);
    desk.clearNotice();
    if (key === 'delete' && brand.status === EcommBrandStatus.Approved)
      setDeletion({ id: brand.id, name: desk.nameOf(brand) });
    else if (key === 'pause' || key === 'delete' || key === 'withdraw-deletion')
      setPending(pendingChange(key, brand, desk.deletionFor(brand.id)));
    else openBrandPage(navigation, brand.id, key);
  };

  return (
    <StackScreen title={t('partners.ecommBrandPage.yourBrands')} testID="brand-list-screen">
      <RefreshScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          paddingBottom: 48 + barRoom.height,
        }}
      >
        <YStack gap={16}>
          <DeskSearch
            value={desk.search}
            onChange={desk.setSearch}
            label={t('partners.ecommBrandPage.searchPlaceholder')}
            testID="brand-list-search"
          />
          <Text fontSize={13} color="$muted">
            {t('partners.ecommBrandPage.heroIntro')}
          </Text>
          <DeskNotice notice={desk.notice} testID="brand-list-notice" />
          <DeskBody
            isLoading={desk.isLoading}
            error={desk.error}
            isEmpty={desk.rows.length === 0}
            emptyTitle={t('partners.ecommBrandPage.noBrandsYetCreateYourFirst')}
            emptyIcon="storefront"
            onRetry={desk.reload}
            testID="brand-list"
          >
            <YStack gap={spacing.cardGap} testID="brand-list-rows">
              {desk.rows.map((brand, index) => (
                <RiseItem key={brand.id} index={index}>
                  <SurfaceCard padding={0} overflow="hidden">
                    <BrandRow
                      brand={brand}
                      request={desk.deletionFor(brand.id)}
                      onOpen={() => navigation.navigate('BrandDetails', { id: brand.id })}
                      onMenu={() => setMenuFor(brand)}
                    />
                  </SurfaceCard>
                </RiseItem>
              ))}
            </YStack>
            <DeskPager
              page={desk.page}
              pages={desk.pages}
              onPage={desk.setPage}
              testID="brand-list-pager"
            />
          </DeskBody>
        </YStack>
      </RefreshScrollView>
      <DeskPrimaryAction
        label={t('partners.ecommBrandPage.newBrand')}
        testID="brands-new-brand"
        onPress={() => navigation.navigate('BrandWizard')}
        onLayout={barRoom.onLayout}
      />
      {menuFor ? (
        <BrandActionsSheet
          title={desk.nameOf(menuFor)}
          items={brandActionItems(menuFor, desk.deletionFor(menuFor.id))}
          onPick={(key) => pick(menuFor, key)}
          onClose={() => setMenuFor(null)}
        />
      ) : null}
      {pending ? (
        <BrandConfirmDialog
          pending={pending}
          busy={desk.busy}
          name={desk.nameOf(pending.brand)}
          onConfirm={() => {
            if (pending.kind === 'withdraw')
              return desk.withdrawDeletion(pending.brand, pending.request);
            return pending.kind === 'pause'
              ? desk.togglePause(pending.brand)
              : desk.deleteBrand(pending.brand);
          }}
          onClose={() => setPending(null)}
        />
      ) : null}
      {deletion ? (
        <DeletionRequestSheet
          target={deletion}
          onClose={() => setDeletion(null)}
          onDone={desk.deletionChanged}
        />
      ) : null}
    </StackScreen>
  );
}
