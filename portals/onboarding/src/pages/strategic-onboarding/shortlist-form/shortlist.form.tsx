import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Dialog, DialogActions, DialogContent, DialogTitle, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useStrategicTranslation, type StrategicT } from '@duncit/strategic-network';
import { SHORTLIST_LIMITS as LIMITS, type ShortlistFormValues } from './shortlist.types';

interface Props {
  onClose: () => void;
  onSubmit: (values: ShortlistFormValues) => Promise<void>;
}

const buildShortlistSchema = (t: StrategicT) =>
  z.object({
    name: z
      .string()
      .trim()
      .min(1, t('strategic.shortlist.nameRequired'))
      .max(LIMITS.name, t('strategic.shortlist.nameLong', { vars: { max: LIMITS.name } })),
    note: z
      .string()
      .trim()
      .max(LIMITS.note, t('strategic.shortlist.noteLong', { vars: { max: LIMITS.note } })),
  });

/** Names the ticked partners as one shortlist for onboarding. */
export default function ShortlistForm({ onClose, onSubmit }: Readonly<Props>) {
  const { t } = useStrategicTranslation();
  const { control, handleSubmit } = useForm<ShortlistFormValues>({ defaultValues: { name: '', note: '' }, resolver: zodResolver(buildShortlistSchema(t)), mode: 'onTouched' });
  const submit = handleSubmit(onSubmit);
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="strategic-shortlist-title" data-testid="shortlist-dialog">
      <DialogTitle id="strategic-shortlist-title">{t('strategic.shortlist.dialogTitle')}</DialogTitle>
      <DialogContent>
        <Stack component="form" noValidate onSubmit={submit} spacing={1} sx={{ pt: 1 }}>
          <RhfTextField control={control} name="name" required label={t('strategic.shortlist.name')} slotProps={{ htmlInput: { 'data-testid': 'shortlist-name' } }} />
          <RhfTextField control={control} name="note" multiline minRows={3} label={t('strategic.shortlist.note')} slotProps={{ htmlInput: { 'data-testid': 'shortlist-note' } }} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('strategic.cancel')}</DuncitButton>
        <DuncitButton variant="contained" onClick={() => submit()} data-testid="shortlist-submit">
          {t('strategic.shortlist.submit')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
