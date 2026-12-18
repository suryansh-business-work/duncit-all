import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess } from '@duncit/dialogs';
import { CloseShiftForm, type CloseShiftValues } from '../forms/shift';
import { POS_SHIFT } from '../pos.documents';
import { CLOSE_SHIFT } from '../pos.mutations';
import type { PosShift } from '../pos.types';
import { useVenueSmartCopy, type VenueSmartT } from '../shared/copy';
import LoadState from '../shared/LoadState';
import { useReread } from '../../common/host';
import { showPaise } from '../shared/money';
import { paiseOf } from '../shared/moneyRules';
import PosDialog from '../shared/PosDialog';
import { usePosWrite } from '../shared/usePosWrite';

interface Props {
  open: boolean;
  shiftId: string;
  /** The venue's currency symbol, from its POS menu. */
  symbol: string;
  onClose: () => void;
  /** The till closed: the counter reloads its registers when this dialog is dismissed. */
  onClosed: () => void;
}

/** The server's difference in plain words: short, extra, or exact. */
function differenceText(t: VenueSmartT, difference: number, symbol: string): string {
  if (difference < 0) return t('venueSmartWebPos.shift.short', { vars: { amount: showPaise(-difference, symbol) } });
  if (difference > 0) return t('venueSmartWebPos.shift.over', { vars: { amount: showPaise(difference, symbol) } });
  return t('venueSmartWebPos.shift.exact');
}

/** What the till should hold, then the count; after closing, the server's figures (never a local sum). */
export default function CloseShiftDialog({ open, shiftId, symbol, onClose, onClosed }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const reread = useReread();
  const write = usePosWrite();
  const [closed, setClosed] = useState<PosShift | null>(null);
  const shift = useQuery(POS_SHIFT, { variables: { id: shiftId }, skip: !open, fetchPolicy: 'network-only' });
  const [closeShift] = useMutation(CLOSE_SHIFT);
  const live = shift.data?.venueShift;

  const submit = async (values: CloseShiftValues) => {
    const answer = await write.run(`close:${shiftId}`, () =>
      closeShift({
        variables: { input: { shift_id: shiftId, counted_cash_paise: paiseOf(values.counted_cash), note: values.note.trim() || undefined } },
      }),
    );
    if (!answer?.data) return;
    notifySuccess(t('venueSmartWebPos.shift.closed'));
    setClosed(answer.data.closeVenueShift);
  };
  const dismiss = () => {
    onClose();
    if (closed) onClosed();
  };

  return (
    <PosDialog open={open} title={t(closed ? 'venueSmartWebPos.shift.resultTitle' : 'venueSmartWebPos.shift.closeTitle')} onClose={dismiss} testId="close-shift-dialog">
      {closed ? (
        <Stack spacing={2} role="status">
          <Typography>{`${t('venueSmartWebPos.shift.expected')}: ${showPaise(closed.expected_cash_paise ?? 0, symbol)}`}</Typography>
          <Typography>{`${t('venueSmartWebPos.settings.shifts.colCounted')}: ${showPaise(closed.counted_cash_paise ?? 0, symbol)}`}</Typography>
          <Typography variant="h6" component="p" data-testid="close-shift-difference">
            {differenceText(t, closed.difference_paise ?? 0, symbol)}
          </Typography>
          <DuncitButton variant="contained" onClick={dismiss} data-testid="close-shift-done">
            {t('venueSmartWebPos.common.close')}
          </DuncitButton>
        </Stack>
      ) : (
        <LoadState loading={!live} error={live ? null : shift.error} onRetry={reread(shift.refetch, 'pos.shift')} testId="close-shift">
          <Stack spacing={2}>
            <Typography data-testid="close-shift-expected">
              {`${t('venueSmartWebPos.shift.expected')}: ${showPaise(live?.expected_cash_paise ?? 0, symbol)}`}
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {`${t('venueSmartWebPos.shift.takings')}: ${showPaise(live?.totals?.total_paise ?? 0, symbol)}`}
            </Typography>
            {live && live.pending_upi > 0 ? <Alert severity="warning">{t('venueSmartWebPos.shift.pendingUpi', { vars: { count: live.pending_upi } })}</Alert> : null}
            <CloseShiftForm onSubmit={submit} onCancel={dismiss} />
          </Stack>
        </LoadState>
      )}
    </PosDialog>
  );
}
