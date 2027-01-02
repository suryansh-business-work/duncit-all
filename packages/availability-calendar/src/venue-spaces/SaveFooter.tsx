import { createPortal } from 'react-dom';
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
  /** The form Save submits when it is drawn outside it. */
  formId?: string;
  /** Where Save is drawn instead of here, on the page's pinned bar; null until that place exists. */
  slot?: Element | null;
}

/** The foot of a setup form: what the last save said, and its Save button. */
export default function SaveFooter({ testId, status, dirty, formId, slot }: Readonly<Props>) {
  const { t } = useTranslation();
  const save = (
    <DuncitButton
      type="submit"
      form={formId}
      variant="contained"
      startIcon={<SaveRoundedIcon />}
      loading={status.saving}
      disabled={status.saving || !dirty}
      data-testid={`${testId}-save`}
    >
      {t('partners.venueSetup.save')}
    </DuncitButton>
  );
  return (
    <Stack spacing={1}>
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
      {slot === undefined ? (
        <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
          {save}
        </Stack>
      ) : (
        slot && createPortal(save, slot)
      )}
    </Stack>
  );
}
