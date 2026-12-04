import { Link as RouterLink } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Alert, Card, Chip, Stack } from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import { DuncitButton } from '@duncit/buttons';
import { Loader } from '@duncit/ui';
import { hostCategoryPath, parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/shell';
import StudioPageHeader from '../../components/studio/StudioPageHeader';
import { PARTNER_HOST_CATEGORIES, type PartnerHostCategoriesData } from './queries';

/**
 * Host Options → Your Categories: the Super › Category › Sub paths the host is
 * approved for, written by `hostCategoryPath` as mWeb and the app write them,
 * and the way to apply for another: the button opens the application
 * (category, then that category's survey) right here at /host/apply.
 */
export default function HostCategoriesPage() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<PartnerHostCategoriesData>(PARTNER_HOST_CATEGORIES, {
    fetchPolicy: 'cache-and-network',
  });
  const categories = data?.myHost?.host_categories ?? [];

  let body = null;
  if (loading && !data) {
    body = <Loader size={24} sx={{ py: 4 }} />;
  } else if (error) {
    body = (
      <Alert severity="error" data-testid="host-categories-error">
        {parseApiError(error)}
      </Alert>
    );
  } else if (categories.length > 0) {
    body = (
      <Card variant="outlined" sx={{ p: 2 }}>
        <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap' }} data-testid="host-categories-list">
          {categories.map((category) => {
            const path = hostCategoryPath(category);
            return <Chip key={path} label={path} data-testid="host-category-row" />;
          })}
        </Stack>
      </Card>
    );
  }

  return (
    <Stack spacing={2.5} sx={{ width: '100%', maxWidth: 900 }} data-testid="host-categories-page">
      <StudioPageHeader title={t('mweb.studioOptions.hostCategories')} hint={t('mweb.studioOptions.hostCategoriesHint')} />
      {body}
      <DuncitButton
        component={RouterLink}
        to="/host/apply"
        variant="contained"
        startIcon={<AddRoundedIcon />}
        data-testid="host-categories-apply"
        sx={{ alignSelf: 'flex-start' }}
      >
        {t('mweb.hostApply.hostANewCategory')}
      </DuncitButton>
    </Stack>
  );
}
