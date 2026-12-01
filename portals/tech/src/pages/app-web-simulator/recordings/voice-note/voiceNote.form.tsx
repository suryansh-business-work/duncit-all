import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Grid } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { FormActionsRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { VOICE_NOTE_MAX, voiceNoteSchema, type VoiceNoteForm } from './voiceNote.types';

interface Props {
  busy: boolean;
  onSubmit: (values: VoiceNoteForm) => Promise<void>;
  onCancel: () => void;
}

/** What the note says in writing, beside the sound. */
export default function VoiceNoteFormBody({ busy, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => voiceNoteSchema({ noteTooLong: t('simulatorStudio.review.noteTooLong', { vars: { max: VOICE_NOTE_MAX } }) }), [t]);
  const { control, handleSubmit } = useForm<VoiceNoteForm>({ resolver: zodResolver(schema), defaultValues: { note: '' } });
  return (
    <Grid container spacing={1} component="form" noValidate onSubmit={handleSubmit(onSubmit)}>
      <Grid size={12}>
        <RhfTextField control={control} name="note" label={t('simulatorStudio.voice.note')} />
      </Grid>
      <FormActionsRow
        submitLabel={t('simulatorStudio.voice.save')}
        busy={busy}
        secondaryAction={
          <DuncitButton onClick={onCancel} disabled={busy}>
            {t('simulatorStudio.voice.discard')}
          </DuncitButton>
        }
      />
    </Grid>
  );
}
