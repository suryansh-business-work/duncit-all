import { Stack, Typography } from '@mui/material';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import { brandLogCard, parseApiError } from '@duncit/utils';
import { SURFACE_SX } from '../../theme';
import { useTranslation } from '../../i18n/useTranslation';
import { useDateFormat } from '../../utils/dateFormat';
import DeskBody from '../brand-studio-shared/DeskBody';
import DeskPager from '../brand-studio-shared/DeskPager';
import DeskSearch from '../brand-studio-shared/DeskSearch';
import Fact from '../brand-studio-shared/Fact';
import ToneChip from '../brand-studio-shared/ToneChip';
import { useDeskTable } from '../brand-studio-shared/useDeskTable';
import { BRAND_CHANGE_LOGS } from './console-queries';

/** Every change made to the brand, newest first, whoever made it. Native twin: brand-list/BrandLogs. */
export default function BrandLogs({ brandId }: Readonly<{ brandId: string }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const desk = useDeskTable({
    document: BRAND_CHANGE_LOGS,
    pageOf: (data) => data.entityChangeLogsTable,
    sortBy: 'created_at',
    extra: { id: brandId },
  });
  return (
    <Stack spacing={2} data-testid="brand-logs">
      <Stack spacing={0.25}>
        <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>{t('shell.brandConsole.logsTitle')}</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>{t('shell.brandConsole.logsSubtitle')}</Typography>
      </Stack>
      <DeskSearch value={desk.search} onChange={desk.setSearch} label={t('shell.brandConsole.logsSearch')} testId="brand-logs-search" />
      <DeskBody
        loading={desk.loading}
        error={desk.error ? parseApiError(desk.error, t('mweb.brandOrders.loadFailed')) : null}
        empty={desk.rows.length === 0}
        emptyTitle={t('shell.brandConsole.logsEmpty')}
        emptyIcon={<HistoryRoundedIcon />}
        onRetry={desk.retry}
        testId="brand-logs"
      >
        {desk.rows.map((row) => {
          const card = brandLogCard(t, row);
          return (
            <Stack key={row.id} spacing={0.75} sx={{ ...SURFACE_SX, p: 2, overflowWrap: 'anywhere' }} data-testid={`brand-log-${row.id}`}>
              <Stack direction="row" sx={{ gap: 1, alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography component="h3" variant="subtitle2" sx={{ fontWeight: 700 }}>{card.title}</Typography>
                <ToneChip label={card.action} tone={card.tone} />
              </Stack>
              <Fact label={t('shell.brandConsole.colOld')} value={card.oldValue} />
              <Fact label={t('shell.brandConsole.colNew')} value={card.newValue} />
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>{card.by} · {formatDateTime(row.created_at)}</Typography>
            </Stack>
          );
        })}
        <DeskPager page={desk.page} pages={desk.pages} onPage={desk.setPage} testId="brand-logs-pager" />
      </DeskBody>
    </Stack>
  );
}
