import { useCallback, useEffect, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { YStack } from 'tamagui';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { logs } from '@duncit/logs';

import { KeyboardScreen } from '@/components/KeyboardScreen';
import { PillTabs, type PillTab } from '@/components/PillTabs';
import { RefreshScrollView, useRefreshRegistration } from '@/components/PullToRefresh';
import { AppliedFilterChips } from '@/components/shop/AppliedFilterChips';
import { PodShopSlider } from '@/components/shop/PodShopSlider';
import { RentablePodsList } from '@/components/shop/RentablePodsList';
import { ShopCategorySlider } from '@/components/shop/ShopCategorySlider';
import { ShopFilterScreen } from '@/components/shop/ShopFilterScreen';
import { ShopHeader } from '@/components/shop/ShopHeader';
import { ShopResults } from '@/components/shop/ShopResults';
import { ShopSearch } from '@/components/shop/ShopSearch';
import { ShopSortSheet } from '@/components/shop/ShopSortSheet';
import { ShopToolsRow } from '@/components/shop/ShopToolsRow';
import { ShopProductsDocument } from '@/graphql/shop';
import { useHomeData } from '@/hooks/useHomeFeed';
import { useShopFilters } from '@/hooks/useShopFilters';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';

export type ShopProduct = ResultOf<typeof ShopProductsDocument>['availablePodProducts'][number];

export type ShopSort = 'NAME' | 'PRICE_ASC' | 'PRICE_DESC';

type ShopTab = 'shop' | 'rent';
const SHOP_TABS: readonly PillTab<ShopTab>[] = [
  { key: 'shop', labelKey: 'venueRentals.guest.shopTab' },
  { key: 'rent', labelKey: 'venueRentals.guest.rentTab' },
];

/** Pure sort helper shared with tests (twin of mWeb's sortShopProducts). */
export function sortShopProducts(products: ShopProduct[], sort: ShopSort): ShopProduct[] {
  const copy = [...products];
  if (sort === 'PRICE_ASC') return copy.sort((a, b) => a.unit_cost - b.unit_cost);
  if (sort === 'PRICE_DESC') return copy.sort((a, b) => b.unit_cost - a.unit_cost);
  return copy.sort((a, b) => a.product_name.localeCompare(b.product_name));
}

/** Pod Shop — the platform-wide browse catalogue of approved, pod-available
 * products: search, the promo hero, the category slider, then sort and filter
 * over the product grid. Typing a search drops the tabs, hero and slider so the
 * results start at the top. RN twin of mWeb's ShopPage / ShopTabsPage. */
export function ShopScreen() {
  const { t } = useTranslation();
  const { categories } = useHomeData();
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  const filters = useShopFilters(categories, products);
  const [sheet, setSheet] = useState<'sort' | 'filter' | null>(null);
  const closeSheet = () => setSheet(null);
  const searching = filters.query.trim() !== '';
  // A super category alone is marked on the slider already; anything narrower gets its chip.
  // (`activeCount` counts the whole category cascade as one, so it cannot tell them apart.)
  const chipped = filters.categoryId !== '' || filters.activeCount > (filters.superId ? 1 : 0);

  // The "Deliver to" pincode, once the header knows it (null until then) — the
  // list leaves out brands that do not deliver there.
  const [pincode, setPincode] = useState<string | null>(null);
  // Pod Shop | Pod Rent — the same switch as mWeb's /shop.
  const [tab, setTab] = useState<ShopTab>('shop');

  useEffect(() => {
    if (pincode === null) return;
    let active = true;
    setIsLoading(true);
    setFailed(false);
    graphqlRequest(ShopProductsDocument, pincode ? { deliveryPincode: pincode } : {}, {
      auth: true,
    })
      .then((data) => active && setProducts(data.availablePodProducts))
      .catch((error: unknown) => {
        logs.mobileApp.error('ShopScreen', 'loadProducts', { error });
        if (active) setFailed(true);
      })
      .finally(() => active && setIsLoading(false));
    return () => {
      active = false;
    };
  }, [attempt, pincode]);

  // Pull-to-refresh reloads the catalogue.
  useRefreshRegistration(reload);

  const strip = (
    <PillTabs
      underline
      ink
      tabs={SHOP_TABS}
      value={tab}
      onChange={setTab}
      ariaLabel={t('mweb.shop.title')}
      testIDPrefix="shop-tab"
    />
  );

  return (
    <YStack flex={1} testID="shop-screen" backgroundColor="$surface">
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1 }}>
        <ShopHeader onPincodeChange={setPincode} />
        {tab === 'shop' ? <ShopSearch query={filters.query} onChange={filters.setQuery} /> : null}
        <KeyboardScreen>
          {tab === 'rent' ? (
            <>
              {strip}
              <RefreshScrollView flex={1} contentContainerStyle={{ paddingBottom: 32 }}>
                <RentablePodsList />
              </RefreshScrollView>
            </>
          ) : (
            <RefreshScrollView
              flex={1}
              stickyHeaderIndices={[1]}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: 32 }}
            >
              {/* Three children always, so the sticky one stays the second. */}
              <YStack>
                {searching ? null : strip}
                {searching ? null : <PodShopSlider />}
              </YStack>
              <YStack backgroundColor="$surface">
                {!searching && filters.superOptions.length > 0 ? (
                  <ShopCategorySlider
                    label={t('mweb.common.category')}
                    options={[['', t('mweb.common.all')], ...filters.superOptions]}
                    value={filters.superId}
                    onSelect={filters.selectSuper}
                  />
                ) : null}
                <ShopToolsRow
                  count={filters.visible.length}
                  searching={searching}
                  sort={filters.sort}
                  filterCount={filters.activeCount}
                  onSort={() => setSheet('sort')}
                  onFilter={() => setSheet('filter')}
                />
                {searching || chipped ? <AppliedFilterChips filters={filters} /> : null}
              </YStack>
              <ShopResults
                loading={isLoading}
                failed={failed}
                onRetry={reload}
                products={filters.visible}
              />
            </RefreshScrollView>
          )}
        </KeyboardScreen>
      </SafeAreaView>
      <ShopSortSheet
        open={sheet === 'sort'}
        sort={filters.sort}
        onPick={filters.setSort}
        onClose={closeSheet}
      />
      <ShopFilterScreen open={sheet === 'filter'} filters={filters} onClose={closeSheet} />
    </YStack>
  );
}
