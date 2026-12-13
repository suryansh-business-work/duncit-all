import { useMemo } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Grid, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import SaveIcon from '@mui/icons-material/SaveOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { CAPTION_MAX_CUES, type CaptionCue } from '@duncit/utils';
import CaptionPreview from '../CaptionPreview';
import CueRow from './CueRow';
import VttButtons from './VttButtons';
import { captionCuesFormSchema, nextCue, toCaptionCuesValues, type CaptionCuesFormValues } from './caption-cues.types';

interface Props {
  /** The stored lines the editor opens on. */
  initialCues: readonly CaptionCue[];
  /** The video the preview plays. */
  videoUrl: string;
  /** The name an exported .vtt is saved under. */
  fileName: string;
  submitting: boolean;
  errorMessage: string | null;
  onSubmit: (values: CaptionCuesFormValues) => Promise<void>;
}

/** One language's subtitle lines, edited by hand next to the video they play over. */
export default function CaptionCuesForm({ initialCues, videoUrl, fileName, submitting, errorMessage, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => captionCuesFormSchema(t), [t]);
  const { control, handleSubmit, getValues, watch } = useForm<CaptionCuesFormValues>({
    defaultValues: toCaptionCuesValues(initialCues),
    resolver: zodResolver(schema),
    mode: 'onTouched',
  });
  const { fields, append, remove, replace } = useFieldArray({ control, name: 'cues' });
  const cues = watch('cues');

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate data-testid="caption-cues-form">
      <Stack spacing={2}>
        {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 7 }}>
            <Stack spacing={2}>
              <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                <DuncitButton
                  variant="outlined"
                  size="small"
                  startIcon={<AddIcon />}
                  disabled={fields.length >= CAPTION_MAX_CUES}
                  onClick={() => append(nextCue(getValues('cues')))}
                >
                  {t('websiteApp.apps.captions.addCue')}
                </DuncitButton>
                <VttButtons fileName={fileName} current={() => getValues('cues')} onImport={replace} />
              </Stack>
              {fields.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  {t('websiteApp.apps.captions.noCues')}
                </Typography>
              ) : (
                fields.map((field, index) => <CueRow key={field.id} control={control} index={index} onRemove={() => remove(index)} />)
              )}
            </Stack>
          </Grid>
          <Grid size={{ xs: 12, md: 5 }}>
            <Stack spacing={1}>
              <Typography variant="subtitle2">{t('websiteApp.apps.captions.preview')}</Typography>
              <CaptionPreview videoUrl={videoUrl} cues={cues} />
            </Stack>
          </Grid>
        </Grid>
        <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton type="submit" variant="contained" startIcon={<SaveIcon />} loading={submitting} data-testid="caption-cues-save">
            {t('websiteApp.apps.captions.save')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
