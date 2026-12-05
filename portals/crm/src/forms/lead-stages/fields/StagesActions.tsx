import { Stack, Typography } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import UndoIcon from '@mui/icons-material/Undo';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';

interface Props {
  dirty: boolean;
  busy: boolean;
  onDiscard: () => void;
}

/** The unsaved-changes notice with Discard changes, and Save stages. */
export default function StagesActions({ dirty, busy, onDiscard }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' }, justifyContent: 'flex-end' }}>
      {dirty && (
        <Typography role="status" variant="body2" sx={{ color: 'warning.main', fontWeight: 600, mr: { sm: 'auto' } }} data-testid="stages-unsaved">
          {t('crmFunnel.stages.unsaved')}
        </Typography>
      )}
      {dirty && (
        <DuncitButton variant="text" startIcon={<UndoIcon />} onClick={onDiscard} disabled={busy} data-testid="stages-discard">
          {t('crmFunnel.stages.discard')}
        </DuncitButton>
      )}
      <DuncitButton type="submit" variant="contained" startIcon={<SaveIcon />} loading={busy} disabled={!dirty} data-testid="stages-save">
        {busy ? t('crmFunnel.stages.saving') : t('crmFunnel.stages.save')}
      </DuncitButton>
    </Stack>
  );
}
