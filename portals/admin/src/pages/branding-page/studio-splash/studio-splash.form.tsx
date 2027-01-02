import { useEffect, useMemo } from 'react';
import { useController, useForm, type Control } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, FormHelperText, Stack } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import SplashMediaField from '../SplashMediaField';
import { SPLASH_PORTRAIT_IMAGE, SPLASH_PORTRAIT_VIDEO } from '../sizeGuides';
import { makeStudioSplashSchema } from './studio-splash.schema';
import type { StudioSplashFormProps, StudioSplashValues } from './studio-splash.types';

const FOLDER = '/branding/studio';

/** One of the two splashes: the phone one, or the one for a wide screen. */
function SplashSlot({ control, fold }: Readonly<{ control: Control<StudioSplashValues>; fold?: boolean }>) {
  const { t } = useTranslation();
  const url = useController({ control, name: fold ? 'splash_fold_url' : 'splash_url' });
  const type = useController({ control, name: fold ? 'splash_fold_type' : 'splash_type' });
  return (
    <Stack spacing={0.5}>
      <SplashMediaField
        heading={t(fold ? 'admin.branding.splashFold' : 'admin.branding.splash')}
        labels={{
          image: t(fold ? 'admin.branding.splashFoldImage' : 'admin.branding.splashImage'),
          video: t(fold ? 'admin.branding.splashFoldVideo' : 'admin.branding.splashVideo'),
        }}
        hints={{
          image: fold ? t('admin.branding.splashFoldImageHint') : SPLASH_PORTRAIT_IMAGE,
          video: fold ? t('admin.branding.splashFoldVideoHint') : SPLASH_PORTRAIT_VIDEO,
        }}
        url={url.field.value}
        type={type.field.value}
        folder={FOLDER}
        previewRatio={fold ? 9 / 10 : 9 / 16}
        onUrl={url.field.onChange}
        onType={type.field.onChange}
      />
      {url.fieldState.error && <FormHelperText error>{url.fieldState.error.message}</FormHelperText>}
    </Stack>
  );
}

/** A studio app's boot splash: what it shows on a phone, and on a wide screen. */
export default function StudioSplashForm({ initialValues, saving, error, onSubmit }: Readonly<StudioSplashFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeStudioSplashSchema(t), [t]);
  const { control, handleSubmit, reset, formState } = useForm<StudioSplashValues>({
    defaultValues: initialValues,
    resolver: zodResolver(schema),
  });

  // Re-seeds when the stored values change (a save, or a refetch).
  useEffect(() => {
    reset(initialValues);
  }, [initialValues, reset]);

  return (
    <Stack component="form" noValidate spacing={2.5} onSubmit={handleSubmit((values) => onSubmit(values))} data-testid="studio-splash-form">
      <SplashSlot control={control} />
      <SplashSlot control={control} fold />
      {error && <Alert severity="error">{error}</Alert>}
      <DuncitButton
        type="submit"
        variant="contained"
        startIcon={<SaveIcon />}
        disabled={saving || !formState.isDirty}
        sx={{ alignSelf: 'flex-start' }}
        data-testid="save-studio-splash"
      >
        {saving ? t('admin.loginPages.saving') : t('admin.loginPages.save')}
      </DuncitButton>
    </Stack>
  );
}
