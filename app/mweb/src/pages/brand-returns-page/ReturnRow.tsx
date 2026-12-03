import { ButtonBase, Stack, Typography } from '@mui/material';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import { formatMoney } from '@duncit/utils';
import type { Translate } from '../../i18n/fallback';
import { useTranslation } from '../../i18n/useTranslation';
import { useDateFormat } from '../../utils/dateFormat';
import ToneChip from '../brand-studio-shared/ToneChip';
import type { BrandReturn } from './queries';
import { returnStatus } from './return-labels';

/** "Name × 2", or "Name × 2 + 3 more". */
export function returnItemsSummary(t: Translate, row: Pick<BrandReturn, 'items'>): string {
  const [first] = row.items;
  if (!first) return '—';
  const line = t('partners.returns.itemLine', { vars: { name: first.name, qty: first.qty } });
  return row.items.length > 1 ? t('partners.returns.itemsMore', { vars: { first: line, more: row.items.length - 1 } }) : line;
}

export function ReturnStatusChip({ status, testId }: Readonly<{ status: string; testId?: string }>) {
  const { t } = useTranslation();
  const label = returnStatus(status);
  return <ToneChip label={t(label.key)} tone={label.tone} testId={testId} />;
}

/** One return: number, status, buyer and items, order and date, amount. Native twin: ReturnRow. */
export default function ReturnRow({ row, onOpen }: Readonly<{ row: BrandReturn; onOpen: () => void }>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const title = t('partners.returns.detailTitle', { vars: { no: row.return_no } });
  return (
    <ButtonBase
      onClick={onOpen}
      aria-label={title}
      data-testid={`brand-return-${row.id}`}
      sx={{ width: '100%', gap: 1.25, px: 2, py: 1.5, minHeight: 48, justifyContent: 'flex-start', textAlign: 'left' }}
    >
      <Stack spacing={0.5} sx={{ flex: 1, minWidth: 0 }}>
        <Stack direction="row" sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{title}</Typography>
          <ReturnStatusChip status={row.status} testId={`brand-return-status-${row.id}`} />
        </Stack>
        <Typography variant="body2" noWrap sx={{ color: 'text.secondary' }}>
          {row.buyer_name} · {returnItemsSummary(t, row)}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('partners.returns.colOrder')}: {row.order_no} · {formatDate(row.created_at) || '—'}
        </Typography>
      </Stack>
      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{formatMoney(row.gross, { decimals: 2 })}</Typography>
      <ChevronRightRoundedIcon fontSize="small" sx={{ color: 'text.secondary' }} />
    </ButtonBase>
  );
}
