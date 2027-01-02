import type { ReactNode } from 'react';
import { YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { DeskBody } from '@/components/brand-studio/DeskBody';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import type { useBrandProduct } from '@/hooks/useBrandProduct';
import type { BrandProduct } from '@/hooks/useBrandProducts';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  title: string;
  testID: string;
  right?: ReactNode;
  desk: ReturnType<typeof useBrandProduct>;
  /** The loaded page scrolls by itself, to pin its own action under the scroll. */
  ownScroll?: boolean;
  children: (product: BrandProduct) => ReactNode;
}

/** A page about one saved listing: loading, failed (with Retry), not found, or the page itself. */
export function ProductPage({
  title,
  testID,
  right,
  desk,
  ownScroll = false,
  children,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { product } = desk;
  if (ownScroll && product && !desk.isLoading && !desk.error) {
    return (
      <StackScreen title={title} testID={testID} right={right}>
        {children(product)}
      </StackScreen>
    );
  }
  return (
    <StackScreen title={title} testID={testID} right={right}>
      <RefreshScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          paddingBottom: 48,
        }}
      >
        <DeskBody
          isLoading={desk.isLoading}
          error={desk.error}
          isEmpty={!product}
          emptyTitle={t('partners.listProductsPage.productListingWasNotFound')}
          emptyIcon="inventory-2"
          onRetry={desk.reload}
          testID="brand-product"
        >
          {product ? <YStack gap={16}>{children(product)}</YStack> : null}
        </DeskBody>
      </RefreshScrollView>
    </StackScreen>
  );
}
