import { useState, type ReactNode } from 'react';
import { Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Stack, Typography } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import type { ReturnDecision, ReturnDecisionValues } from '@duncit/forms/schemas';
import { formatMoney } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import DeskNotice, { type DeskNoticeValue } from '../brand-studio-shared/DeskNotice';
import type { BrandReturn } from './queries';
import ReturnActionButtons from './ReturnActionButtons';
import ReturnDetailSections from './ReturnDetailSections';
import { ReturnStatusChip } from './ReturnRow';
import { ReturnDecisionForm } from './return-decision-form';
import type { ReturnStep } from './useBrandReturns';

interface Props {
  row: BrandReturn;
  busy: ReturnDecision | ReturnStep | null;
  notice: DeskNoticeValue | null;
  onClose: () => void;
  onDecide: (decision: ReturnDecision, values: ReturnDecisionValues) => Promise<boolean>;
  onStep: (step: ReturnStep) => Promise<boolean>;
}

type Panel = 'detail' | ReturnDecision | 'refund';

/** One return: the detail with its next steps, the approve / reject note, and the refund confirm. Native twin: ReturnDetailSheet. */
export default function ReturnDetailDialog({ row, busy, notice, onClose, onDecide, onStep }: Readonly<Props>) {
  const { t } = useTranslation();
  const [panel, setPanel] = useState<Panel>('detail');
  const amount = formatMoney(row.gross, { decimals: 2 });
  const run = (send: Promise<unknown>, component: string) => fireAndForget(send, logs.mWeb, 'BrandReturnsPage', component);
  let title: string;
  let body: ReactNode;
  let footer: ReactNode = null;

  if (panel === 'approve' || panel === 'reject') {
    title = t(panel === 'reject' ? 'partners.returns.rejectTitle' : 'partners.returns.approveTitle', { vars: { no: row.return_no } });
    body = (
      <ReturnDecisionForm
        decision={panel}
        busy={busy === panel}
        onCancel={() => setPanel('detail')}
        onSubmit={(values) => run(onDecide(panel, values).then((done) => done && setPanel('detail')), 'decide')}
      />
    );
  } else if (panel === 'refund') {
    title = t('partners.returns.refundConfirmTitle', { vars: { no: row.return_no } });
    body = <Typography variant="body2" sx={{ color: 'text.secondary' }}>{t('partners.returns.refundConfirmBody', { vars: { amount } })}</Typography>;
    footer = (
      <DialogActions>
        <DuncitButton onClick={() => setPanel('detail')} disabled={busy === 'refund'} data-testid="return-refund-cancel">{t('shell.common.cancel')}</DuncitButton>
        <DuncitButton
          variant="contained"
          loading={busy === 'refund'}
          onClick={() => run(onStep('refund').then(() => setPanel('detail')), 'refund')}
          data-testid="return-refund-confirm"
        >
          {t('partners.returns.refundBuyer')}
        </DuncitButton>
      </DialogActions>
    );
  } else {
    title = t('partners.returns.detailTitle', { vars: { no: row.return_no } });
    body = (
      <Stack spacing={2} data-testid="return-detail">
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('partners.returns.detailSubtitle', { vars: { order: row.order_no, buyer: row.buyer_name, amount } })}
        </Typography>
        <ReturnStatusChip status={row.status} testId="return-detail-status" />
        <DeskNotice notice={notice} testId="return-notice" />
        <ReturnActionButtons row={row} busy={busy} onDecide={setPanel} onRefund={() => setPanel('refund')} onStep={(step) => run(onStep(step), 'step')} />
        <ReturnDetailSections row={row} />
      </Stack>
    );
  }

  return (
    <Dialog open fullWidth maxWidth="sm" onClose={busy ? undefined : onClose} aria-labelledby="return-dialog-title" data-testid="return-dialog">
      <DialogTitle id="return-dialog-title" sx={{ fontWeight: 700, pr: 6 }}>
        {title}
        <IconButton aria-label={t('shell.common.close')} onClick={onClose} disabled={Boolean(busy)} sx={{ position: 'absolute', right: 8, top: 8 }}>
          <CloseRoundedIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent>{body}</DialogContent>
      {footer}
    </Dialog>
  );
}
