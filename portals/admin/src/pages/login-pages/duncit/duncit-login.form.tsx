import { useEffect } from 'react';
import { Controller, useForm, useWatch, type Control } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Box, FormControlLabel, Stack, Switch, Typography } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import MediaPickerField from '../../../components/MediaPickerField';
import { duncitLoginSchema } from './duncit-login.schema';
import type { DuncitLoginFormProps, DuncitLoginValues } from './duncit-login.types';

type Kind = 'image' | 'video';

/** One backdrop: its switch, and its picker while the switch is on. */
function BackdropField({ control, kind }: Readonly<{ control: Control<DuncitLoginValues>; kind: Kind }>) {
  const { t } = useTranslation();
  const enabledName = `login_background_${kind}_enabled` as const;
  const urlName = `login_background_${kind}_url` as const;
  const label = t(kind === 'image' ? 'admin.branding.loginBackgroundImage' : 'admin.branding.loginBackgroundVideo');
  const enabled = useWatch({ control, name: enabledName });
  const url = useWatch({ control, name: urlName });
  return (
    <Stack spacing={1}>
      <Controller
        control={control}
        name={enabledName}
        render={({ field }) => (
          <FormControlLabel control={<Switch checked={field.value} onChange={(e) => field.onChange(e.target.checked)} />} label={label} />
        )}
      />
      {enabled && (
        <Controller
          control={control}
          name={urlName}
          render={({ field }) => (
            <MediaPickerField
              label={label}
              value={field.value}
              onChange={field.onChange}
              folder="/branding/login"
              accept={kind === 'image' ? 'image/*' : 'video/*'}
              showPreview={kind === 'image'}
              helperText={t(kind === 'image' ? 'admin.branding.loginBackgroundImageSize' : 'admin.branding.loginBackgroundVideoSize')}
            />
          )}
        />
      )}
      {enabled && kind === 'video' && url && (
        <Box
          component="video"
          src={url}
          muted
          loop
          autoPlay
          playsInline
          // A looping preview needs a way to pause it (WCAG 2.2.2).
          controls
          sx={{ width: 234, height: 132, objectFit: 'cover', borderRadius: 1.5, border: 1, borderColor: 'divider', bgcolor: 'action.hover' }}
        />
      )}
    </Stack>
  );
}

/**
 * The backdrop behind the Duncit app's sign-in and sign-up screens on mWeb and
 * the native app (moved here from Branding). With both switches off the apps
 * draw their built-in gradient; a video wins when both are on, and the clients
 * apply that same rule.
 */
export default function DuncitLoginForm({ initialValues, saving, error, onSubmit }: Readonly<DuncitLoginFormProps>) {
  const { t } = useTranslation();
  const { control, handleSubmit, reset, formState } = useForm<DuncitLoginValues>({
    defaultValues: initialValues,
    resolver: zodResolver(duncitLoginSchema),
  });

  // Re-seeds when the stored values change (a save, or a refetch).
  useEffect(() => {
    reset(initialValues);
  }, [initialValues, reset]);

  return (
    <Stack component="form" noValidate spacing={2.5} onSubmit={handleSubmit((values) => onSubmit(values))} data-testid="duncit-login-form">
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('admin.branding.loginBackgroundHint')}
      </Typography>
      <BackdropField control={control} kind="image" />
      <BackdropField control={control} kind="video" />
      {error && <Alert severity="error">{error}</Alert>}
      <DuncitButton
        type="submit"
        variant="contained"
        startIcon={<SaveIcon />}
        disabled={saving || !formState.isDirty}
        sx={{ alignSelf: 'flex-start' }}
        data-testid="save-duncit-login"
      >
        {saving ? t('admin.loginPages.saving') : t('admin.loginPages.save')}
      </DuncitButton>
    </Stack>
  );
}
