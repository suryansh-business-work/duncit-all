import { useCallback, useId, useMemo } from 'react';
import { useController, useForm, type Control, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Chip, FormHelperText, Grid, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { FormActionsRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { optionsOf } from '../../shared/labels';
import { NEW_ASPECT_KEY, PRESET_KEY } from '../labels';
import RecordingPicker from '../pickers/RecordingPicker';
import type { RecordingRow } from '../queries';
import { BLANK_VIDEO, MAX_RECORDINGS, NAME, createVideoSchema, type CreateVideoForm as Values } from './create-video.types';

interface Props {
  busy: boolean;
  onSubmit: (values: Values) => void;
  onCancel: () => void;
}

/** The recordings in the order they will play, and the table they are picked from. */
function RecordingsField({ control }: Readonly<{ control: Control<Values> }>) {
  const { t } = useTranslation();
  const errorId = useId();
  const { field, fieldState } = useController({ control, name: 'recordings' });
  const { value, onChange } = field;
  const picked = useMemo(() => value.map((recording) => recording.id), [value]);
  const add = useCallback((row: RecordingRow) => onChange([...value, { id: row.id, title: row.title }]), [onChange, value]);
  return (
    <Stack spacing={1} role="group" aria-label={t('simulatorEditor.create.recordings')} aria-describedby={errorId}>
      <Typography variant="subtitle2" component="h3">
        {t('simulatorEditor.create.recordings')}
      </Typography>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
        {value.map((recording, index) => (
          <Chip
            key={recording.id}
            label={t('simulatorEditor.create.pickedRecording', { vars: { number: index + 1, title: recording.title } })}
            onDelete={() => onChange(value.filter((entry) => entry.id !== recording.id))}
            data-testid={`simulator-picked-${recording.id}`}
          />
        ))}
      </Stack>
      <FormHelperText id={errorId} error={Boolean(fieldState.error)}>
        {fieldState.error?.message ?? t('simulatorEditor.create.recordingsHint', { vars: { max: MAX_RECORDINGS } })}
      </FormHelperText>
      <RecordingPicker picked={picked} onPick={add} />
    </Stack>
  );
}

export default function CreateVideoFormBody({ busy, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(
    () =>
      createVideoSchema({
        name: t('simulatorEditor.create.nameLength', { vars: { min: NAME.min, max: NAME.max } }),
        recordings: t('simulatorEditor.create.pickOne'),
        tooMany: t('simulatorEditor.create.tooMany', { vars: { max: MAX_RECORDINGS } }),
      }),
    [t],
  );
  const { control, handleSubmit } = useForm<Values>({ resolver: zodResolver(schema) as unknown as Resolver<Values>, defaultValues: BLANK_VIDEO });
  return (
    <Grid container spacing={2} component="form" noValidate onSubmit={handleSubmit(onSubmit)}>
      <Grid size={12}>
        <RhfTextField control={control} name="name" label={t('shell.common.name')} required slotProps={{ htmlInput: { 'data-testid': 'simulator-video-name' } }} />
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }}>
        <RhfSelect control={control} name="preset" label={t('simulatorEditor.output.preset')} options={optionsOf(PRESET_KEY, t)} />
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }}>
        <RhfSelect control={control} name="aspect" label={t('simulatorEditor.output.aspect')} options={optionsOf(NEW_ASPECT_KEY, t)} />
      </Grid>
      <Grid size={12}>
        <RhfSwitch control={control} name="auto_edit" label={t('simulatorEditor.create.autoEdit')} hint={t('simulatorEditor.create.autoEditHint')} />
      </Grid>
      <Grid size={12}>
        <RecordingsField control={control} />
      </Grid>
      <FormActionsRow
        submitLabel={t('simulatorEditor.create.submit')}
        busy={busy}
        secondaryAction={
          <DuncitButton onClick={onCancel} disabled={busy}>
            {t('shell.common.cancel')}
          </DuncitButton>
        }
      />
    </Grid>
  );
}
