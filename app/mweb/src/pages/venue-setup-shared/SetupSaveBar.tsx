import { Alert, Stack } from '@mui/material';
import SaveRoundedIcon from '@mui/icons-material/SaveRounded';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  testId: string;
  saving: boolean;
  saved: boolean;
  error: string | null;
  /** Nothing changed since the last save — Save stays off, as in the Partner app. */
  dirty: boolean;
  /** Omitted when the card is a <form>: Save then submits it. */
  onSave?: () => void;
}

/** A setup card's foot: what the last save said, and Save (`partners.venueSetup.*`). */
export default function SetupSaveBar({ testId, saving, saved, error, dirty, onSave }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1.25}>
      {error && (
        <Alert severity="error" data-testid={`${testId}-error`}>
          {error}
        </Alert>
      )}
      {saved && (
        <Alert severity="success" role="status" data-testid={`${testId}-saved`}>
          {t('partners.venueSetup.saved')}
        </Alert>
      )}
      <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
        <DuncitButton
          type={onSave ? 'button' : 'submit'}
          variant="contained"
          startIcon={<SaveRoundedIcon />}
          loading={saving}
          disabled={saving || !dirty}
          onClick={onSave}
          data-testid={`${testId}-save`}
        >
          {t('partners.venueSetup.save')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
