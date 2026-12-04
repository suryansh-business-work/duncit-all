import { Alert, ButtonBase, Stack, Typography } from '@mui/material';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import { brandOrderItemsSummary, deletionRefundFacts, orderRefundStatus } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { useDateFormat } from '../../utils/dateFormat';
import Fact from '../brand-studio-shared/Fact';
import ToneChip from '../brand-studio-shared/ToneChip';
import type { DeletionRefundRow as Row } from './queries';

/** One cancelled order and its refund. Native twin: brand-studio/DeletionRefundRow. */
export default function DeletionRefundRow({ row, onOpen }: Readonly<{ row: Row; onOpen: () => void }>) {
  const { t } = useTranslation();
  const formats = useDateFormat();
  const refund = orderRefundStatus(row.refund.status);
  return (
    <ButtonBase
      onClick={onOpen}
      aria-label={row.order_no}
      data-testid={`deletion-refund-${row.id}`}
      sx={{ width: '100%', gap: 1.25, px: 2, py: 1.5, justifyContent: 'flex-start', textAlign: 'left' }}
    >
      <Stack spacing={0.5} sx={{ flex: 1, minWidth: 0 }}>
        <Stack direction="row" sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{row.order_no}</Typography>
          <ToneChip label={t(refund.key)} tone={refund.tone} testId={`deletion-refund-status-${row.id}`} />
        </Stack>
        <Typography variant="body2" noWrap sx={{ color: 'text.secondary' }}>{row.buyer_name} · {brandOrderItemsSummary(t, row.line_items)}</Typography>
        {deletionRefundFacts(t, row, formats).map((fact) => (
          <Fact key={fact.label} label={fact.label} value={fact.value} />
        ))}
        {row.refund.error && (
          <Alert severity="error" data-testid={`deletion-refund-error-${row.id}`}>
            {t('partners.deletionRefunds.colProblem')}: {row.refund.error}
          </Alert>
        )}
      </Stack>
      <ChevronRightRoundedIcon fontSize="small" sx={{ color: 'text.secondary' }} />
    </ButtonBase>
  );
}
