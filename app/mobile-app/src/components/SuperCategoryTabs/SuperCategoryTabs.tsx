import { XStack } from 'tamagui';

import { Skeleton } from '@/components/Skeleton';
import { AIRY_SPACE } from '@/components/ui-standard';
import { useSuperCategories } from '@/hooks/useSuperCategories';

import { SuperCategoryHeading } from './SuperCategoryHeading';

/**
 * Super-category switch — "For You" / "For Your Pet" — on every tab the choice
 * narrows: the names as big headings, as on Home. Tamagui twin of mWeb's
 * SuperCategoryTabs; names stay admin-managed, and like mWeb there is no "All".
 */
export function SuperCategoryTabs() {
  const { superCats, selectedSlug, select, isLoading } = useSuperCategories();

  if (isLoading && superCats.length === 0) {
    return (
      <XStack paddingHorizontal={AIRY_SPACE.gutter} paddingBottom={8}>
        <Skeleton width="100%" height={48} radius={8} />
      </XStack>
    );
  }
  if (superCats.length === 0) return null;

  return <SuperCategoryHeading items={superCats} selectedSlug={selectedSlug} onSelect={select} />;
}
