import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useReputationCopy } from '../copy';

interface Props {
  submitLabel: string;
  /** The save is running: both buttons wait, so it cannot be sent twice. */
  busy: boolean;
  onCancel?: () => void;
  testId: string;
}

/** A Reviews & ratings form's last row: Cancel, then the one main action. */
export default function FormActions({ submitLabel, busy, onCancel, testId }: Readonly<Props>) {
  const { t } = useReputationCopy();
  return (
    <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
      {onCancel ? (
        <DuncitButton onClick={onCancel} disabled={busy} data-testid={`${testId}-cancel`}>
          {t('venueReputation.common.cancel')}
        </DuncitButton>
      ) : null}
      <DuncitButton type="submit" variant="contained" disabled={busy} data-testid={`${testId}-submit`}>
        {submitLabel}
      </DuncitButton>
    </Stack>
  );
}
