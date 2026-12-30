import { useEffect, useMemo } from 'react';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import AddPhotoAlternateIcon from '@mui/icons-material/AddPhotoAlternate';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import SaveIcon from '@mui/icons-material/Save';
import { DuncitButton } from '@duncit/buttons';
import { STUDIO_LOGIN_SLIDES_MAX, makeStudioLoginSlidesSchema, type StudioLoginSlidesValues } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/shell';
import MediaPickerField from '../../../components/MediaPickerField';
import type { StudioLoginFormProps } from './studio-login.types';

/**
 * A login screen's slider (a studio app's, or the member app's intro): its
 * pictures in order, each picked from the
 * media library, moved up or down, or removed. No pictures is a valid answer —
 * the app then shows the ones it ships with.
 */
export default function StudioLoginForm({
  intro,
  emptyText,
  max = STUDIO_LOGIN_SLIDES_MAX,
  testId = 'studio-login',
  initialValues,
  saving,
  error,
  onSubmit,
}: Readonly<StudioLoginFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeStudioLoginSlidesSchema(t, max), [t, max]);
  const { control, handleSubmit, reset, formState } = useForm<StudioLoginSlidesValues>({
    defaultValues: initialValues,
    resolver: zodResolver(schema),
    mode: 'onTouched',
  });
  const { fields, append, remove, move } = useFieldArray({ control, name: 'slides' });

  // Re-seeds when the stored values change (a save, or a refetch).
  useEffect(() => {
    reset(initialValues);
  }, [initialValues, reset]);

  const full = fields.length >= max;
  const listError = formState.errors.slides?.root?.message ?? formState.errors.slides?.message;

  return (
    <Stack component="form" noValidate spacing={2} onSubmit={handleSubmit((values) => onSubmit(values))} data-testid={`${testId}-form`}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {intro}
      </Typography>
      {fields.length === 0 && <Alert severity="info">{emptyText}</Alert>}
      {fields.map((field, index) => {
        const n = index + 1;
        return (
          <Stack key={field.id} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
            <Controller
              control={control}
              name={`slides.${index}.url`}
              render={({ field: input, fieldState }) => (
                <Stack sx={{ flex: 1, minWidth: 0 }}>
                  <MediaPickerField
                    label={t('admin.loginPages.slide', { vars: { n } })}
                    value={input.value}
                    onChange={input.onChange}
                    folder="/branding/login"
                    accept="image/*"
                    helperText={fieldState.error?.message ?? t('admin.loginPages.slideSize')}
                  />
                </Stack>
              )}
            />
            <Tooltip title={t('admin.loginPages.moveUp', { vars: { n } })}>
              <span>
                <IconButton aria-label={t('admin.loginPages.moveUp', { vars: { n } })} disabled={index === 0} onClick={() => move(index, index - 1)}>
                  <ArrowUpwardIcon />
                </IconButton>
              </span>
            </Tooltip>
            <Tooltip title={t('admin.loginPages.moveDown', { vars: { n } })}>
              <span>
                <IconButton
                  aria-label={t('admin.loginPages.moveDown', { vars: { n } })}
                  disabled={index === fields.length - 1}
                  onClick={() => move(index, index + 1)}
                >
                  <ArrowDownwardIcon />
                </IconButton>
              </span>
            </Tooltip>
            <Tooltip title={t('admin.loginPages.remove', { vars: { n } })}>
              <IconButton aria-label={t('admin.loginPages.remove', { vars: { n } })} onClick={() => remove(index)}>
                <DeleteOutlineIcon />
              </IconButton>
            </Tooltip>
          </Stack>
        );
      })}
      {listError && <Alert severity="error">{listError}</Alert>}
      {error && <Alert severity="error">{error}</Alert>}
      <Stack direction="row" spacing={1.5}>
        <DuncitButton variant="outlined" startIcon={<AddPhotoAlternateIcon />} disabled={full} onClick={() => append({ url: '' })}>
          {t('admin.loginPages.addSlide')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" startIcon={<SaveIcon />} disabled={saving || !formState.isDirty} data-testid={`save-${testId}`}>
          {saving ? t('admin.loginPages.saving') : t('admin.loginPages.save')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
