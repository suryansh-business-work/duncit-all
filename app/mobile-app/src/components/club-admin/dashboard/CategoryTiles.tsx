import { Fragment } from 'react';
import { Text, YStack } from 'tamagui';
import { clubAdminCategoryFacts, type ClubAdminCategoryRow } from '@duncit/utils';

import { GroupLabel } from '@/components/GroupLabel';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useTranslation } from '@/hooks/useTranslation';
import { NavRow, RowDivider } from '../NavRow';

interface Props {
  categories: readonly ClubAdminCategoryRow[];
}

/** "Your Categories" — one row per category inside one card, biggest first
 * (server order). mWeb twin: DashboardCategoryTiles. */
export function CategoryTiles({ categories }: Readonly<Props>) {
  const { t } = useTranslation();

  return (
    <YStack gap={12} testID="club-dashboard-categories">
      <GroupLabel title={t('clubAdmin.dashboard.yourCategories')} />
      <Text fontSize={14} color="$muted">
        {t('clubAdmin.dashboard.yourCategoriesHint')}
      </Text>
      <SurfaceCard padding={0} overflow="hidden">
        {categories.length === 0 ? (
          <Text testID="club-dashboard-categories-empty" padding={16} fontSize={14} color="$muted">
            {t('clubAdmin.dashboard.categoriesEmpty')}
          </Text>
        ) : null}
        {categories.map((row, index) => (
          <Fragment key={row.category_id}>
            {index > 0 ? <RowDivider /> : null}
            <NavRow
              testID={`club-dashboard-category-${row.category_id}`}
              icon="category"
              label={row.name}
              caption={clubAdminCategoryFacts(row, t)}
              captionTestID={`club-dashboard-category-${row.category_id}-facts`}
            />
          </Fragment>
        ))}
      </SurfaceCard>
    </YStack>
  );
}
