import { Typography } from '@mui/material';
import { brandOrderItemsSummary, deletionRefundFacts, orderRefundStatus } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { useDateFormat } from '../../utils/dateFormat';
import DeskCard from '../brand-studio-shared/DeskCard';
import Fact from '../brand-studio-shared/Fact';
import ToneChip from '../brand-studio-shared/ToneChip';
import type { DeletionRefundRow as Row } from './queries';

/** One cancelled order and its refund. Native twin: brand-studio/DeletionRefundRow. */
export default function DeletionRefundRow({ row, onOpen }: Readonly<{ row: Row; onOpen: () => void }>) {
  const { t } = useTranslation();
  const formats = useDateFormat();
  const refund = orderRefundStatus(row.refund.status);
  return (
    <DeskCard
      testId={`deletion-refund-${row.id}`}
      label={row.order_no}
      onOpen={onOpen}
      title={row.order_no}
      trailing={<ToneChip label={t(refund.key)} tone={refund.tone} testId={`deletion-refund-status-${row.id}`} />}
    >
      <Typography variant="body2" noWrap sx={{ color: 'text.secondary' }}>{row.buyer_name} · {brandOrderItemsSummary(t, row.line_items)}</Typography>
      {deletionRefundFacts(t, row, formats).map((fact) => (
        <Fact key={fact.label} split label={fact.label} value={fact.value} />
      ))}
      {row.refund.error && (
        <Typography role="alert" variant="body2" sx={{ color: 'error.main' }} data-testid={`deletion-refund-error-${row.id}`}>
          {t('partners.deletionRefunds.colProblem')}: {row.refund.error}
        </Typography>
      )}
    </DeskCard>
  );
}
