import { Typography } from '@mui/material';
import { brandReturnItemsSummary, brandReturnStatus, formatMoney } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { useDateFormat } from '../../utils/dateFormat';
import DeskCard from '../brand-studio-shared/DeskCard';
import ToneChip from '../brand-studio-shared/ToneChip';
import type { BrandReturn } from './queries';

export function ReturnStatusChip({ status, testId }: Readonly<{ status: string; testId?: string }>) {
  const { t } = useTranslation();
  const label = brandReturnStatus(status);
  return <ToneChip label={t(label.key)} tone={label.tone} testId={testId} />;
}

/** One return: number, status, buyer and items, order and date, amount. Native twin: ReturnRow. */
export default function ReturnRow({ row, onOpen }: Readonly<{ row: BrandReturn; onOpen: () => void }>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const title = t('partners.returns.detailTitle', { vars: { no: row.return_no } });
  return (
    <DeskCard
      testId={`brand-return-${row.id}`}
      label={title}
      onOpen={onOpen}
      title={title}
      trailing={<Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{formatMoney(row.gross, { decimals: 2 })}</Typography>}
      footer={{
        chip: <ReturnStatusChip status={row.status} testId={`brand-return-status-${row.id}`} />,
        meta: (
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('partners.returns.colOrder')}: {row.order_no} · {formatDate(row.created_at) || '—'}
          </Typography>
        ),
      }}
    >
      <Typography variant="body2" noWrap sx={{ color: 'text.secondary' }}>
        {row.buyer_name} · {brandReturnItemsSummary(t, row.items)}
      </Typography>
    </DeskCard>
  );
}
