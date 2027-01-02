import { Box, Divider, Stack, Typography } from '@mui/material';
import AssignmentReturnRoundedIcon from '@mui/icons-material/AssignmentReturnRounded';
import { parseApiError } from '@duncit/utils';
import StudioPageHeader from '../../components/StudioPageHeader';
import { SURFACE_SX } from '../../theme';
import { useTranslation } from '../../i18n/useTranslation';
import DeskBody from '../brand-studio-shared/DeskBody';
import DeskNotice from '../brand-studio-shared/DeskNotice';
import DeskPager from '../brand-studio-shared/DeskPager';
import DeskSearch from '../brand-studio-shared/DeskSearch';
import ReturnDetailDialog from './ReturnDetailDialog';
import ReturnRow from './ReturnRow';
import { useBrandReturns } from './useBrandReturns';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

/**
 * Brand Studio → Product Returns (/products/returns): the returns buyers
 * raised on the partner's brands, and each step on one — approve or reject,
 * retry the pickup, mark received, refund. Native twin: BrandReturnsScreen.
 */
export default function BrandReturnsPage() {
  const { t } = useTranslation();
  const desk = useBrandReturns();
  const { selected } = desk;
  return (
    <Stack spacing={2.5} sx={{ maxWidth: 760, mx: 'auto', width: '100%' }} data-testid="brand-returns-page">
      <StudioPageHeader icon={<AssignmentReturnRoundedIcon fontSize="small" />} title={t('mweb.studioOptions.productReturns')} />
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>{t('partners.returns.intro')}</Typography>
      <DeskSearch value={desk.search} onChange={desk.setSearch} label={t('partners.returns.searchPlaceholder')} testId="brand-returns-search" />
      {!selected && <DeskNotice notice={desk.notice} testId="brand-returns-notice" />}
      <DeskBody
        loading={desk.loading}
        error={desk.error ? parseApiError(desk.error, t('mweb.brandOrders.loadFailed')) : null}
        empty={desk.rows.length === 0}
        emptyTitle={t('partners.returns.empty')}
        emptyIcon={<AssignmentReturnRoundedIcon />}
        onRetry={desk.retry}
        testId="brand-returns"
      >
        <Box component="ul" data-testid="brand-returns-list" sx={{ ...SURFACE_SX, overflow: 'hidden', listStyle: 'none', m: 0, p: 0, ...RISE_CHILDREN_SX }}>
          {desk.rows.map((row, index) => (
            <Box component="li" key={row.id}>
              {index > 0 && <Divider />}
              <ReturnRow row={row} onOpen={() => desk.open(row)} />
            </Box>
          ))}
        </Box>
        <DeskPager page={desk.page} pages={desk.pages} onPage={desk.setPage} testId="brand-returns-pager" />
      </DeskBody>
      {selected && (
        <ReturnDetailDialog
          row={selected}
          busy={desk.busy}
          notice={desk.notice}
          onClose={desk.close}
          onDecide={(decision, values) => desk.decide(decision, selected.id, values)}
          onStep={(step) => desk.step(step, selected.id)}
        />
      )}
    </Stack>
  );
}
