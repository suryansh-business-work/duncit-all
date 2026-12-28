import { useNavigate, useParams } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Avatar, Box, Stack, Typography } from '@mui/material';
import StorefrontRoundedIcon from '@mui/icons-material/StorefrontRounded';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { parseApiError } from '@duncit/utils';
import StudioPageHeader from '../../components/StudioPageHeader';
import { SURFACE_SX } from '../../theme';
import type { Translate } from '../../i18n/fallback';
import { useTranslation } from '../../i18n/useTranslation';
import DeskBody from '../brand-studio-shared/DeskBody';
import { brandPortalPath } from '../brand-list-page/brand-actions';
import { BrandStatusChips } from '../brand-list-page/BrandChips';
import BrandAnalytics from './BrandAnalytics';
import BrandLogs from './BrandLogs';
import BrandOverview from './BrandOverview';
import { MY_BRAND_DETAILS } from './queries';

const TAB_PREFIX = 'brand-details';
type BrandTab = 'overview' | 'analytics' | 'logs';
const tabItems = (t: Translate): DuncitTabItem<BrandTab>[] => [
  { value: 'overview', label: t('partners.brandDetails.tabOverview'), testId: 'brand-details-tab-overview' },
  { value: 'analytics', label: t('partners.brandDetails.tabAnalytics'), testId: 'brand-details-tab-analytics' },
  { value: 'logs', label: t('partners.brandDetails.tabLogs'), testId: 'brand-details-tab-logs' },
];

/**
 * Brand Studio → a brand (/products/brands/:brandId): its header, go-live
 * standing and facts, its sales and its activity log, with the doors to its setup, products and settings;
 * warehouses open the mWeb warehouses page on this brand.
 * Native twin: BrandDetailsScreen.
 */
export default function BrandDetailsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { brandId = '' } = useParams();
  const tabs = useTabParam<BrandTab>({ items: tabItems(t), fallback: 'overview' });
  const result = useQuery(MY_BRAND_DETAILS, { variables: { id: brandId }, fetchPolicy: 'cache-and-network' });
  const brand = result.data?.myEcommBrand ?? null;
  const name = brand?.brand_name || t('partners.ecommBrandPage.untitledBrand');
  const open = (key: 'setup' | 'integrations' | 'products' | 'settings') => navigate(brandPortalPath({ id: brandId }, key));
  const approved = brand?.status === 'APPROVED';
  const locked = brand?.status === 'SUBMITTED' || approved;
  const failure = !brand && result.error ? parseApiError(result.error, t('mweb.brandOrders.loadFailed')) : null;
  const button = (testId: string, label: string, onClick: () => void) => (
    <DuncitButton variant="outlined" size="small" onClick={onClick} data-testid={testId}>{label}</DuncitButton>
  );

  return (
    <Stack spacing={2.5} sx={{ p: 2, maxWidth: 760, mx: 'auto', width: '100%' }} data-testid="brand-details-page">
      <StudioPageHeader icon={<StorefrontRoundedIcon fontSize="small" />} title={brand ? name : t('partners.brandDetails.tabOverview')} />
      <DeskBody
        loading={result.loading && !brand}
        error={failure}
        empty={!brand}
        emptyTitle={t('partners.brandDetails.notFound')}
        emptyIcon={<StorefrontRoundedIcon />}
        onRetry={() => fireAndForget(result.refetch(), logs.mWeb, 'BrandDetailsPage', 'retry')}
        testId="brand-details"
      >
        {brand && (
          <Stack spacing={2}>
            <Stack spacing={1.5} sx={{ ...SURFACE_SX, p: 2 }} data-testid="brand-details-header">
              <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center' }}>
                {brand.logo_url && <Avatar variant="rounded" src={brand.logo_url} alt="" sx={{ width: 64, height: 64 }} />}
                <Stack spacing={0.5} sx={{ minWidth: 0 }}>
                  <Typography component="h2" variant="h6" sx={{ fontWeight: 800 }}>{name}</Typography>
                  {brand.tagline && <Typography variant="body2" sx={{ color: 'text.secondary' }}>{brand.tagline}</Typography>}
                  {brand.brand_no && <Typography variant="caption" sx={{ color: 'text.secondary' }}>{brand.brand_no}</Typography>}
                </Stack>
              </Stack>
              <BrandStatusChips brand={brand} request={null} />
              <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
                {button('brand-details-setup', t(locked ? 'partners.brandDetails.viewSetup' : 'partners.brandDetails.editSetup'), () => open('setup'))}
                {approved && button('brand-details-products', t('partners.ecommBrandPage.products'), () => open('products'))}
                {button('brand-details-warehouses', t('partners.brandDetails.tabWarehouses'), () => navigate(`/products/warehouses?brand=${encodeURIComponent(brand.id)}`))}
                {button('brand-details-settings', t('partners.ecommBrandPage.brandSettings'), () => open('settings'))}
              </Stack>
            </Stack>
            <DuncitTabs {...tabs} idPrefix={TAB_PREFIX} aria-label={t('partners.brandDetails.tabsLabel')} searchable={false} variant="fullWidth" />
            <Box {...tabPanelProps(TAB_PREFIX, tabs.value)}>
              {tabs.value === 'overview' && <BrandOverview brand={brand} onConnect={() => open('integrations')} />}
              {tabs.value === 'analytics' && <BrandAnalytics brandId={brand.id} />}
              {tabs.value === 'logs' && <BrandLogs brandId={brand.id} />}
            </Box>
          </Stack>
        )}
      </DeskBody>
    </Stack>
  );
}
