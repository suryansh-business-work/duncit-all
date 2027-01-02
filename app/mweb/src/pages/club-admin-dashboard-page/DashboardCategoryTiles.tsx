import { Card, CardContent, Skeleton, Stack, Typography } from '@mui/material';
import CategoryRoundedIcon from '@mui/icons-material/CategoryRounded';
import { clubAdminCategoryFacts, type ClubAdminCategoryRow } from '@duncit/utils';
import GroupLabel from '../../components/GroupLabel';
import QuickActionList from '../../components/club-admin/QuickActionList';
import { useTranslation } from '../../i18n/useTranslation';

const SKELETON_KEYS = ['a', 'b'];

interface Props {
  categories: ClubAdminCategoryRow[];
  loading: boolean;
}

/**
 * The categories a Club Admin works in, read off the clubs assigned to them:
 * the role carries no category of its own, so the question is only answerable
 * club by club. Native twin: CategoryTiles.
 */
export default function DashboardCategoryTiles({ categories, loading }: Readonly<Props>) {
  const { t } = useTranslation();

  let body = (
    <Card>
      <CardContent>
        <Typography data-testid="dashboard-category-tiles-empty" variant="body2" sx={{ color: 'text.secondary' }}>
          {t('clubAdmin.dashboard.categoriesEmpty')}
        </Typography>
      </CardContent>
    </Card>
  );
  if (loading) {
    body = (
      <Stack data-testid="dashboard-category-tiles-loading" spacing={1}>
        {SKELETON_KEYS.map((key) => (
          <Skeleton key={key} variant="rounded" height={56} />
        ))}
      </Stack>
    );
  } else if (categories.length > 0) {
    body = (
      <QuickActionList
        testId="dashboard-category-tiles-list"
        actions={categories.map((row) => ({
          key: row.category_id,
          testId: `dashboard-category-tile-${row.category_id}`,
          icon: <CategoryRoundedIcon fontSize="small" />,
          label: row.name,
          caption: clubAdminCategoryFacts(row, t),
        }))}
      />
    );
  }

  return (
    <Stack data-testid="dashboard-category-tiles" spacing={1.5}>
      <GroupLabel testId="dashboard-category-tiles-header" title={t('clubAdmin.dashboard.yourCategories')} />
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('clubAdmin.dashboard.yourCategoriesHint')}
      </Typography>
      {body}
    </Stack>
  );
}
