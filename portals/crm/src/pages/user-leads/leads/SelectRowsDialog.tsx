import { useId } from 'react';
import { Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import type { WaRowRange } from '@duncit/utils';
import { WaRowRangeForm } from '../../../forms/wa-row-range';

interface Props {
  open: boolean;
  /** How many rows the view has. */
  total: number;
  onClose: () => void;
  onSelect: (range: WaRowRange) => void;
}

/** Picks rows From to To of the view, across its pages. */
export default function SelectRowsDialog({ open, total, onClose, onSelect }: Readonly<Props>) {
  const { t } = useTranslation();
  const formId = useId();

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{t('crmWaLeads.rows.title')}</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5}>
          <DialogContentText>{t('crmWaLeads.rows.hint', { count: total })}</DialogContentText>
          <WaRowRangeForm
            formId={formId}
            total={total}
            onSubmit={(range) => {
              onSelect(range);
              onClose();
            }}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('shell.common.cancel')}</DuncitButton>
        <DuncitButton type="submit" form={formId} variant="contained">
          {t('crmWaLeads.rows.apply')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
