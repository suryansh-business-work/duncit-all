import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useFloorCopy } from '../../common/copy';

interface Props {
  /** The save is running: both buttons wait, so it cannot be sent twice. */
  busy: boolean;
  onCancel: () => void;
  /** The Save button's test id; Cancel adds `-cancel`. */
  testId: string;
}

/** The last row of a camera form in a dialog: Cancel and Save, half each. */
export default function DialogFooter({ busy, onCancel, testId }: Readonly<Props>) {
  const { t } = useFloorCopy();
  return (
    <Stack direction="row" spacing={1} sx={{ '& > *': { flex: 1 } }}>
      <DuncitButton variant="outlined" color="inherit" disabled={busy} onClick={onCancel} data-testid={`${testId}-cancel`}>
        {t('venueSmartCameras.common.cancel')}
      </DuncitButton>
      <DuncitButton type="submit" variant="contained" disabled={busy} data-testid={testId}>
        {t('venueSmartCameras.common.save')}
      </DuncitButton>
    </Stack>
  );
}
