import { useEffect, useMemo } from 'react';
import { useFieldArray, useForm, type Control, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Card, CardContent, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { SCENE_LIMITS, buildVideoScenesSchema, newScene, sceneValues, type VideoScenesFormProps, type VideoScenesFormValues } from './video-scenes.types';

interface SceneFieldsProps {
  control: Control<VideoScenesFormValues, unknown, VideoScenesFormValues>;
  index: number;
  /** Absent for the only scene: a video keeps one. */
  onRemove?: () => void;
}

function SceneFields({ control, index, onRemove }: Readonly<SceneFieldsProps>) {
  const { t } = useTranslation();
  const number = index + 1;
  return (
    <Card variant="outlined" data-testid={`video-scene-${index}`}>
      <CardContent>
        <Stack spacing={1.5}>
          <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="subtitle2" component="h3">
              {t('marketing.videoGen.think.sceneNumber', { vars: { number } })}
            </Typography>
            {onRemove && (
              <DuncitIconButton size="small" onClick={onRemove} aria-label={t('marketing.videoGen.think.removeScene', { vars: { number } })}>
                <DeleteOutlineIcon fontSize="small" />
              </DuncitIconButton>
            )}
          </Stack>
          <RhfTextField
            control={control}
            name={`scenes.${index}.visual_prompt`}
            label={t('marketing.videoGen.think.visualPrompt')}
            hint={t('marketing.videoGen.think.visualPromptHint')}
            multiline
            minRows={2}
            size="small"
            required
            slotProps={{ htmlInput: { 'data-testid': `video-scene-prompt-${index}` } }}
          />
          <RhfTextField control={control} name={`scenes.${index}.negative_prompt`} label={t('marketing.videoGen.think.negativePrompt')} size="small" />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
            <RhfTextField control={control} name={`scenes.${index}.on_screen_text`} label={t('marketing.videoGen.think.onScreen')} size="small" />
            <RhfTextField
              control={control}
              name={`scenes.${index}.seconds`}
              label={t('marketing.videoGen.think.seconds')}
              type="number"
              size="small"
              slotProps={{ htmlInput: { min: SCENE_LIMITS.minSeconds, max: SCENE_LIMITS.maxSeconds, step: 0.1, 'data-testid': `video-scene-seconds-${index}` } }}
            />
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}

/** Every scene of the plan, edited together and saved together: their lengths share the video's. */
export default function VideoScenesForm({ scenes, submitting, onSubmit }: Readonly<VideoScenesFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildVideoScenesSchema(t), [t]);
  const { control, handleSubmit, reset, formState } = useForm<VideoScenesFormValues, unknown, VideoScenesFormValues>({
    defaultValues: { scenes: sceneValues(scenes) },
    resolver: zodResolver(schema) as unknown as Resolver<VideoScenesFormValues, unknown, VideoScenesFormValues>,
    mode: 'onChange',
  });
  const list = useFieldArray({ control, name: 'scenes', keyName: 'field_id' });
  // A poll hands the same scenes in a new array; only a real change (a new plan, a save) resets the form.
  const key = JSON.stringify(sceneValues(scenes));
  useEffect(() => {
    reset({ scenes: JSON.parse(key) as VideoScenesFormValues['scenes'] });
  }, [reset, key]);

  return (
    <Stack component="form" spacing={1.5} noValidate onSubmit={handleSubmit((values) => onSubmit(values.scenes))} data-testid="video-scenes-form">
      {list.fields.map((field, index) => (
        <SceneFields key={field.field_id} control={control} index={index} onRemove={list.fields.length > 1 ? () => list.remove(index) : undefined} />
      ))}
      <Stack direction="row" spacing={1}>
        <DuncitButton startIcon={<AddIcon />} disabled={list.fields.length >= SCENE_LIMITS.scenes} onClick={() => list.append(newScene())} data-testid="video-scene-add">
          {t('marketing.videoGen.think.addScene')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" loading={submitting} disabled={!formState.isValid || !formState.isDirty} data-testid="video-scenes-save">
          {t('marketing.videoGen.think.save')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
