import SendIcon from '@mui/icons-material/Send';
import SaveIcon from '@mui/icons-material/Save';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import type { EditableSectionKey } from '@duncit/forms/schemas';
import type { RegisterVenueMode } from './register-venue.types';

interface SaveBarProps {
  mode: RegisterVenueMode;
  active: EditableSectionKey | 'review';
  busy: boolean;
  onSave: () => void;
  onSaveApproved: () => void;
  onSubmit: () => void;
}

/** The venue form's one action for the section on show: save an approved
 * venue's edit, submit the application from Review, or save and move on. */
export default function SaveBar({ mode, active, busy, onSave, onSaveApproved, onSubmit }: Readonly<SaveBarProps>) {
  const { t } = useTranslation();
  if (mode === 'edit-approved') {
    return (
      <DuncitButton
        variant="contained"
        size="large"
        startIcon={<SaveIcon />}
        disabled={busy}
        onClick={onSaveApproved}
        data-testid="register-venue-save-approved"
        sx={{ flex: 1, borderRadius: 1, fontWeight: 800 }}
      >
        {t('partners.registerVenuePage.saveChanges')}
      </DuncitButton>
    );
  }
  if (active === 'review') {
    return (
      <DuncitButton
        variant="contained"
        size="large"
        endIcon={<SendIcon />}
        disabled={busy}
        onClick={onSubmit}
        data-testid="register-venue-submit"
        sx={{ flex: 1, borderRadius: 1, fontWeight: 800 }}
      >
        {t('partners.registerVenuePage.submitForReview')}
      </DuncitButton>
    );
  }
  return (
    <DuncitButton
      variant="contained"
      size="large"
      startIcon={<SaveIcon />}
      disabled={busy}
      onClick={onSave}
      data-testid="register-venue-save"
      sx={{ flex: 1, borderRadius: 1, fontWeight: 800 }}
    >
      {t('partners.registerVenuePage.saveContinue')}
    </DuncitButton>
  );
}
