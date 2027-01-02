import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { onPhone } from '../../common/phone';
import { useVenueSmartCopy } from './copy';

interface Props {
  submitLabel: string;
  /** The save is running: both buttons wait, so it cannot be sent twice. */
  busy: boolean;
  onCancel?: () => void;
  testId: string;
  /** The main action takes something away: a red outline rather than a fill. */
  danger?: boolean;
}

/** A counter form's last row: Cancel, then the one main action. */
export default function FormButtons({ submitLabel, busy, onCancel, testId, danger = false }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  return (
    <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
      {onCancel ? (
        <DuncitButton onClick={onCancel} disabled={busy} sx={onPhone({ flex: 1 })} data-testid={`${testId}-cancel`}>
          {t('venueSmartWebPos.common.cancel')}
        </DuncitButton>
      ) : null}
      <DuncitButton type="submit" variant={danger ? 'outlined' : 'contained'} color={danger ? 'error' : 'primary'} disabled={busy} sx={onPhone({ flex: 1, minHeight: 56 })} data-testid={`${testId}-submit`}>
        {busy ? t('venueSmartWebPos.common.saving') : submitLabel}
      </DuncitButton>
    </Stack>
  );
}
