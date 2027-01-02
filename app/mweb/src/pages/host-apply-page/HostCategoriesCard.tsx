import { useQuery } from '@apollo/client/react';
import { Box, Stack, Typography } from '@mui/material';
import CategoryRoundedIcon from '@mui/icons-material/CategoryRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import SectionHeader from '../../components/SectionHeader';
import RowGroup from '../host-manage-page/RowGroup';
import { useTranslation } from '../../i18n/useTranslation';
import { MY_HOST_CATEGORIES, formatCategoryPath, type HostCategory } from './queries';

function CategoryRow({ category }: Readonly<{ category: HostCategory }>) {
  // The most specific name leads; the path it sits under follows.
  const [title, ...parents] = [
    category.sub_category_name,
    category.category_name,
    category.super_category_name,
  ].filter(Boolean);
  return (
    <Stack
      data-testid="host-category-row"
      direction="row"
      spacing={1.5}
      sx={{ alignItems: 'center', px: 2, py: 1.5 }}
    >
      <CategoryRoundedIcon color="primary" aria-hidden />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ fontSize: '0.9375rem', fontWeight: 600 }}>{title}</Typography>
        {parents.length > 0 && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {parents.reverse().join(' · ')}
          </Typography>
        )}
      </Box>
      <CheckCircleRoundedIcon color="success" aria-hidden />
    </Stack>
  );
}

/**
 * "Your hosting categories" — the categories the host is approved to operate
 * in, one ticked row each. Hidden entirely when empty. Native twin:
 * components/host-manage/HostCategoriesCard.
 */
export default function HostCategoriesCard() {
  const { t } = useTranslation();
  const { data } = useQuery<{ myHost: { host_categories: HostCategory[] } | null }>(
    MY_HOST_CATEGORIES,
    { fetchPolicy: 'cache-and-network' },
  );
  const categories = data?.myHost?.host_categories ?? [];
  if (categories.length === 0) return null;

  return (
    <Stack data-testid="host-categories-card" spacing={1.5}>
      <SectionHeader title={t('mweb.hostManage.yourHostingCategories')} />
      <RowGroup>
        {categories.map((category) => (
          <CategoryRow key={formatCategoryPath(category)} category={category} />
        ))}
      </RowGroup>
    </Stack>
  );
}
