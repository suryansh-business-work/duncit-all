import { useNavigate, useParams } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Box, Paper, Stack } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { DuncitButton } from '@duncit/buttons';
import { PageHeader, QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import { canEditCreative } from '../../media-library-page/roles';
import { POD_BANNER, type PodBanner } from '../queries';
import BannerActions from './BannerActions';
import BannerFacts from './BannerFacts';
import DesignJsonBlock from './DesignJsonBlock';

/** The longest side the preview takes on screen; the file itself is full size. */
const PREVIEW_MAX = 640;

/** One banner: the picture at its own shape, what it was made from, and what can be done with it. */
export default function BannerDetailPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { bannerId = '' } = useParams();
  const { user } = useUserData();
  const { data, loading, error } = useQuery<{ podBanner: PodBanner }>(POD_BANNER, { variables: { id: bannerId }, skip: !bannerId, fetchPolicy: 'cache-and-network' });
  const banner = data?.podBanner;

  return (
    <Stack spacing={2} sx={{ p: 2 }} data-testid="banner-detail-page">
      <PageHeader
        title={banner?.name ?? t('marketing.banners.detailTitle')}
        subtitle={banner ? banner.pod_title : undefined}
        actions={
          <DuncitButton startIcon={<ArrowBackIcon />} onClick={() => navigate('/studio/banners')} data-testid="banner-back">
            {t('marketing.banners.back')}
          </DuncitButton>
        }
      />
      <QueryGuard loading={loading && !banner} error={banner ? undefined : error} notFound={!loading && !error && !banner} loadingLabel={t('marketing.banners.loadingBanner')}>
        {() =>
          banner && (
            <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 3fr) minmax(0, 2fr)' }, alignItems: 'start' }}>
              <Paper variant="outlined" sx={{ p: 2, display: 'flex', justifyContent: 'center', bgcolor: 'action.hover' }}>
                <Box
                  component="img"
                  src={banner.image_url}
                  alt={t('marketing.banners.imageAlt', { vars: { name: banner.name } })}
                  width={banner.width}
                  height={banner.height}
                  sx={{ display: 'block', width: '100%', height: 'auto', maxWidth: PREVIEW_MAX, maxHeight: PREVIEW_MAX, objectFit: 'contain', aspectRatio: `${banner.width} / ${banner.height}` }}
                  data-testid="banner-image"
                />
              </Paper>
              <Stack spacing={2}>
                <BannerActions banner={banner} canEdit={canEditCreative(user?.roles)} />
                <BannerFacts banner={banner} />
                {banner.engine === 'CUSTOM' && <DesignJsonBlock json={banner.design_json} />}
              </Stack>
            </Box>
          )
        }
      </QueryGuard>
    </Stack>
  );
}
