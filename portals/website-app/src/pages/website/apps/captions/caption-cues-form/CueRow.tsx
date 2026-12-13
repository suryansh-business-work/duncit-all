import { Controller, type Control } from 'react-hook-form';
import { Stack, TextField } from '@mui/material';
import DeleteIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { CAPTION_CUE_MAX_CHARS } from '@duncit/utils';
import { toMs, type CaptionCuesFormValues } from './caption-cues.types';

interface Props {
  control: Control<CaptionCuesFormValues>;
  index: number;
  onRemove: () => void;
}

/** One subtitle line: when it shows, when it goes, and what it says. */
export default function CueRow({ control, index, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const n = index + 1;
  const timeField = (name: 'start_ms' | 'end_ms', label: string) => (
    <Controller
      control={control}
      name={`cues.${index}.${name}`}
      render={({ field: { ref, value, onChange, onBlur }, fieldState }) => (
        <TextField
          size="small"
          type="number"
          label={label}
          value={Number.isFinite(value) ? value : ''}
          onChange={(event) => onChange(toMs(event.target.value))}
          onBlur={onBlur}
          inputRef={ref}
          error={!!fieldState.error}
          helperText={fieldState.error?.message}
          slotProps={{ htmlInput: { min: 0, step: 100 } }}
          sx={{ width: { xs: '100%', sm: 150 }, flexShrink: 0 }}
        />
      )}
    />
  );

  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'flex-start' } }} role="group" aria-label={t('websiteApp.apps.captions.line', { vars: { n } })}>
      {timeField('start_ms', t('websiteApp.apps.captions.start'))}
      {timeField('end_ms', t('websiteApp.apps.captions.end'))}
      <Controller
        control={control}
        name={`cues.${index}.text`}
        render={({ field: { ref, ...field }, fieldState }) => (
          <TextField
            {...field}
            inputRef={ref}
            size="small"
            fullWidth
            label={t('websiteApp.apps.captions.text')}
            error={!!fieldState.error}
            helperText={fieldState.error?.message}
            slotProps={{ htmlInput: { maxLength: CAPTION_CUE_MAX_CHARS } }}
          />
        )}
      />
      <DuncitIconButton aria-label={t('websiteApp.apps.captions.removeCue', { vars: { n } })} onClick={onRemove}>
        <DeleteIcon fontSize="small" />
      </DuncitIconButton>
    </Stack>
  );
}
