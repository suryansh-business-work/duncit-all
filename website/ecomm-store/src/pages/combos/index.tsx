import { useQuery } from '@apollo/client/react';
import { Alert, Box, Stack } from '@mui/material';
import RedeemRoundedIcon from '@mui/icons-material/RedeemRounded';
import { parseApiError } from '@duncit/utils';

import { PageSkeleton } from '../../components/PageSkeleton';
import { ComboCard } from '../../components/combos/ComboCard';
import { EmptyState } from '../../components/EmptyState';
import { SectionHeading } from '../../components/SectionHeading';
import { STORE_COMBOS, STORE_COUPONS } from '../../graphql/combos';
import { usePageSeo } from '../../lib/usePageSeo';
import { useStoreT } from '../../i18n';
import { SECTION_GAP } from '../../theme/layout';
import { ShelfHeading } from '../shelf/ShelfHeading';
import { CouponTicket } from './CouponTicket';

const GRID_SX = { listStyle: 'none', p: 0, m: 0, display: 'grid', gap: { xs: '20px', md: '24px' }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' } } as const;

/** /combos: the live sets, then the codes anybody may use. */
export function CombosPage() {
  const { t } = useStoreT();
  usePageSeo(t('ecommStore.combos.title'), t('ecommStore.combos.intro'));
  const { data, loading, error } = useQuery(STORE_COMBOS);
  const coupons = useQuery(STORE_COUPONS).data?.storeCoupons ?? [];
  const combos = data?.storeCombos ?? [];
  return (
    <Stack sx={{ gap: SECTION_GAP }}>
      <Stack sx={{ gap: { xs: '24px', md: '36px' } }}>
        <ShelfHeading title={t('ecommStore.combos.title')} description={t('ecommStore.combos.intro')} />
        {loading && !data ? <PageSkeleton of="cards" /> : null}
        {error ? <Alert severity="error">{parseApiError(error, t('ecommStore.common.loadFailed'))}</Alert> : null}
        {data && combos.length === 0 ? <EmptyState icon={<RedeemRoundedIcon />} title={t('ecommStore.combos.emptyTitle')} body={t('ecommStore.combos.emptyBody')} /> : null}
        <Box component="ul" sx={GRID_SX}>
          {combos.map((combo) => (
            <li key={combo.id}>
              <ComboCard combo={combo} />
            </li>
          ))}
        </Box>
      </Stack>
      {coupons.length > 0 ? (
        <Box component="section" aria-label={t('ecommStore.combos.coupons')}>
          <SectionHeading title={t('ecommStore.combos.coupons')} subtitle={t('ecommStore.combos.couponsNote')} />
          <Box component="ul" sx={GRID_SX}>
            {coupons.map((coupon) => (
              <CouponTicket key={coupon.code} coupon={coupon} />
            ))}
          </Box>
        </Box>
      ) : null}
    </Stack>
  );
}
