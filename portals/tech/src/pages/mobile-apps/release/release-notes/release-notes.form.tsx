import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { RELEASE_NOTES_MAX, releaseNotesSchema, type ReleaseNotesValues } from './release-notes.types';

interface Props {
  initial: string;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (values: ReleaseNotesValues) => void;
}

/** The release notes, edited where the release is made. */
export default function ReleaseNotesForm({ initial, busy, onCancel, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const max = String(RELEASE_NOTES_MAX);
  const messages = { required: t('techMobile.notesRequired'), tooLong: t('techMobile.notesTooLong', { vars: { max } }) };
  const { control, handleSubmit } = useForm<ReleaseNotesValues, unknown, ReleaseNotesValues>({
    defaultValues: { whats_new: initial },
    resolver: zodResolver(releaseNotesSchema(messages)) as unknown as Resolver<ReleaseNotesValues, unknown, ReleaseNotesValues>,
    mode: 'onBlur',
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate data-testid="release-notes-form">
      <Stack spacing={1.5}>
        <RhfTextField
          control={control}
          name="whats_new"
          label={t('techMobile.notesLabel')}
          hint={t('techMobile.notesHint', { vars: { max } })}
          multiline
          minRows={3}
          maxRows={10}
          required
        />
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton size="small" variant="text" onClick={onCancel} disabled={busy}>
            {t('shell.common.cancel')}
          </DuncitButton>
          <DuncitButton size="small" type="submit" variant="contained" loading={busy}>
            {t('techMobile.notesSave')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
