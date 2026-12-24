import { Controller, useFieldArray, type Control } from 'react-hook-form';
import { Stack, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/AddCircleOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { LEARNING_VIDEO_LIMITS, type VideoFormOutput, type VideoFormValues } from './video.types';

interface Props {
  control: Control<VideoFormValues, unknown, VideoFormOutput>;
}

/** Chapters: where each starts (whole seconds, in order) and what it is called. */
export default function ChaptersField({ control }: Readonly<Props>) {
  const { t } = useTranslation();
  const { fields, append, remove } = useFieldArray({ control, name: 'chapters' });
  const max = LEARNING_VIDEO_LIMITS.chaptersMax;
  const nextStart = fields.length === 0 ? 0 : fields[fields.length - 1].start_sec + 1;

  return (
    <Stack spacing={1.5}>
      <Typography variant="subtitle2" component="h3">
        {t('learning.uploads.sectionChapters')}
      </Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('learning.uploads.chaptersHint', { vars: { max } })}
      </Typography>
      {fields.map((field, index) => (
        <Stack key={field.id} direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'flex-start' } }} data-testid={`chapter-row-${index}`}>
          <Controller
            control={control}
            name={`chapters.${index}.start_sec`}
            render={({ field: start, fieldState }) => (
              <TextField
                size="small"
                type="number"
                label={t('learning.uploads.chapterStart')}
                value={start.value ?? ''}
                onChange={(event) => start.onChange(event.target.value === '' ? undefined : Number(event.target.value))}
                onBlur={start.onBlur}
                error={Boolean(fieldState.error)}
                helperText={fieldState.error?.message ?? ' '}
                slotProps={{ htmlInput: { min: 0, step: 1 } }}
                sx={{ width: { sm: (theme) => theme.spacing(20) } }}
              />
            )}
          />
          <RhfTextField control={control} name={`chapters.${index}.title`} size="small" label={t('learning.uploads.chapterTitle')} sx={{ flex: 1 }} />
          <DuncitIconButton aria-label={t('learning.uploads.removeChapter', { vars: { position: index + 1 } })} onClick={() => remove(index)}>
            <DeleteIcon />
          </DuncitIconButton>
        </Stack>
      ))}
      <div>
        <DuncitButton variant="outlined" size="small" startIcon={<AddIcon />} disabled={fields.length >= max} onClick={() => append({ start_sec: nextStart, title: '' })}>
          {t('learning.uploads.addChapter')}
        </DuncitButton>
      </div>
    </Stack>
  );
}
