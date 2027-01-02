import { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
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
import { DeskSearch } from '@/components/brand-studio/DeskSearch';
import { DuncitButton } from '@/components/DuncitButton';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { SurfaceCard } from '@/components/SurfaceCard';
import { EcommBrandStatus } from '@/generated/graphql/graphql';
import type { BrandDeletionTarget } from '@/hooks/useCatalogDeletionRequest';
import { useBrandList, type BrandListRow } from '@/hooks/useBrandList';
import { useThemeColors } from '@/hooks/useThemeColors';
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
  const { onPrimary } = useThemeColors();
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
          paddingBottom: 48,
        }}
      >
        <YStack gap={16}>
          <XStack alignItems="center" gap={12}>
            <Text flex={1} fontSize={13} color="$muted">
              {t('partners.ecommBrandPage.heroIntro')}
            </Text>
            <DuncitButton
              label={t('partners.ecommBrandPage.newBrand')}
              size="sm"
              icon={<MaterialIcons name="add" size={16} color={onPrimary} />}
              testID="brands-new-brand"
              onPress={() => navigation.navigate('BrandWizard')}
            />
          </XStack>
          <DeskSearch
            value={desk.search}
            onChange={desk.setSearch}
            label={t('partners.ecommBrandPage.searchPlaceholder')}
            testID="brand-list-search"
          />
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
            <SurfaceCard testID="brand-list-rows" padding={0} paddingVertical={4} overflow="hidden">
              {desk.rows.map((brand, index) => (
                <RiseItem key={brand.id} index={index}>
                  <YStack borderTopWidth={index === 0 ? 0 : 1} borderColor="$borderColor">
                    <BrandRow
                      brand={brand}
                      request={desk.deletionFor(brand.id)}
                      onOpen={() => navigation.navigate('BrandDetails', { id: brand.id })}
                      onMenu={() => setMenuFor(brand)}
                    />
                  </YStack>
                </RiseItem>
              ))}
            </SurfaceCard>
            <DeskPager
              page={desk.page}
              pages={desk.pages}
              onPage={desk.setPage}
              testID="brand-list-pager"
            />
          </DeskBody>
        </YStack>
      </RefreshScrollView>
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
