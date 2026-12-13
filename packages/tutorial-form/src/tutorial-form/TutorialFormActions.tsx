import { DialogActions } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTutorialTranslation } from '../i18n';

interface Props {
  /** A save is in flight: the submit spins and Cancel waits for it. */
  submitting: boolean;
  onCancel: () => void;
}

/** Cancel + Save at the foot of the Learning dialog; Save is the form's submit. */
export default function TutorialFormActions({ submitting, onCancel }: Readonly<Props>) {
  const { t } = useTutorialTranslation();
  return (
    <DialogActions sx={{ px: 0, pt: 3 }}>
      <DuncitButton onClick={onCancel} disabled={submitting}>
        {t('shell.common.cancel')}
      </DuncitButton>
      <DuncitButton type="submit" variant="contained" loading={submitting} data-testid="tutorial-form-save">
        {t('shell.common.save')}
      </DuncitButton>
    </DialogActions>
  );
}
