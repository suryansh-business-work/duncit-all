import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import CurrencyRupeeRoundedIcon from '@mui/icons-material/CurrencyRupeeRounded';
import { parseApiError } from '@duncit/utils';
import StudioPageHeader from '../../components/StudioPageHeader';
import { useTranslation } from '../../i18n/useTranslation';
import BrandPickerChips, { ALL_BRANDS } from '../brand-studio-shared/BrandPickerChips';
import DeskBody from '../brand-studio-shared/DeskBody';
import DeskPager from '../brand-studio-shared/DeskPager';
import DeskSearch from '../brand-studio-shared/DeskSearch';
import { useDeskTable } from '../brand-studio-shared/useDeskTable';
import { MY_BRAND_OPTIONS } from '../brand-warehouses-page/queries';
import DeletionRefundRow from './DeletionRefundRow';
import { BRAND_DELETION_REFUNDS } from './queries';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

/**
 * Brand Studio → Deletion Refunds (/products/deletion-refunds): orders
 * cancelled because a brand or product was deleted, and each buyer's refund —
 * for one brand or all. A row opens its order. Native twin: BrandDeletionRefundsScreen.
 */
export default function BrandDeletionRefundsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [brandId, setBrandId] = useState(ALL_BRANDS);
  // The picker is a convenience: without the names the list still shows every brand.
  const brands = useQuery(MY_BRAND_OPTIONS).data?.myEcommBrands ?? [];
  const desk = useDeskTable({
    document: BRAND_DELETION_REFUNDS,
    pageOf: (data) => data.myDeletionRefundsTable,
    sortBy: 'cancelled_at',
    extra: { brandId: brandId || null },
  });
  return (
    <Stack spacing={2.5} sx={{ maxWidth: 760, mx: 'auto', width: '100%' }} data-testid="brand-deletion-refunds-page">
      <StudioPageHeader icon={<CurrencyRupeeRoundedIcon fontSize="small" />} title={t('mweb.studioOptions.deletionRefunds')} />
      <BrandPickerChips brands={brands} value={brandId} onChange={setBrandId} testId="deletion-refunds-brand" />
      <DeskSearch value={desk.search} onChange={desk.setSearch} label={t('partners.deletionRefunds.searchPlaceholder')} testId="deletion-refunds-search" />
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>{t('partners.deletionRefunds.intro')}</Typography>
      <DeskBody
        loading={desk.loading}
        error={desk.error ? parseApiError(desk.error, t('mweb.brandOrders.loadFailed')) : null}
        empty={desk.rows.length === 0}
        emptyTitle={t('partners.deletionRefunds.empty')}
        emptyIcon={<CurrencyRupeeRoundedIcon />}
        onRetry={desk.retry}
        testId="deletion-refunds"
      >
        <Stack component="ul" data-testid="deletion-refunds-list" spacing={1.5} sx={{ listStyle: 'none', m: 0, p: 0, ...RISE_CHILDREN_SX }}>
          {desk.rows.map((row) => (
            <DeletionRefundRow key={row.id} row={row} onOpen={() => navigate(`/products/orders/${row.id}`)} />
          ))}
        </Stack>
        <DeskPager page={desk.page} pages={desk.pages} onPage={desk.setPage} testId="deletion-refunds-pager" />
      </DeskBody>
    </Stack>
  );
}
