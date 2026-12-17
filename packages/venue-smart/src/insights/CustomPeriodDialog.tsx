import { useId } from 'react';
import { Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useFloorCopy } from '../common/copy';
import { CustomPeriodForm, type PeriodDateField } from './forms/custom-period';

interface Props {
  from: string;
  to: string;
  DateField: PeriodDateField;
  onClose: () => void;
  onApply: (from: string, to: string) => void;
}

/** "Pick your dates": the custom period's two days; Cancel keeps the period that was showing. */
export default function CustomPeriodDialog({ from, to, DateField, onClose, onApply }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const formId = useId();
  const titleId = useId();
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs" aria-labelledby={titleId} data-testid="period-custom">
      <DialogTitle id={titleId}>{t('venueSmartWebFloor.period.customTitle')}</DialogTitle>
      <DialogContent dividers>
        <DialogContentText sx={{ mb: 2 }}>{t('venueSmartWebFloor.period.customHint')}</DialogContentText>
        <CustomPeriodForm id={formId} from={from} to={to} DateField={DateField} onApply={onApply} />
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose} data-testid="period-custom-cancel">
          {t('venueSmartWebFloor.period.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" form={formId} variant="contained" data-testid="period-custom-apply">
          {t('venueSmartWebFloor.period.apply')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
