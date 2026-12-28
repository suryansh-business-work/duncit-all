import { Alert, Stack } from '@mui/material';
import SaveRoundedIcon from '@mui/icons-material/SaveRounded';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import type { SaveState } from '@duncit/utils';

interface Props {
  testId: string;
  status: SaveState;
  /** Nothing changed since the last save: Save stays off. */
  dirty: boolean;
}

/** The foot of a setup form: what the last save said, and its Save button. */
export default function SaveFooter({ testId, status, dirty }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1.25}>
      {status.error && (
        <Alert severity="error" data-testid={`${testId}-error`}>
          {status.error}
        </Alert>
      )}
      {status.saved && !dirty && (
        <Alert severity="success" role="status" data-testid={`${testId}-saved`}>
          {t('partners.venueSetup.saved')}
        </Alert>
      )}
      <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
        <DuncitButton
          type="submit"
          variant="contained"
          startIcon={<SaveRoundedIcon />}
          loading={status.saving}
          disabled={status.saving || !dirty}
          data-testid={`${testId}-save`}
        >
          {t('partners.venueSetup.save')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
