import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { useTranslation } from '@duncit/shell';
import { errorMessage } from '../../lib/format';
import { Alert, Box, Skeleton, Snackbar, Stack, Typography } from '@mui/material';
import SizesFormatsAccordion from './SizesFormatsAccordion';
import CropPresetsAccordion from './CropPresetsAccordion';
import CompressionAccordion from './CompressionAccordion';
import AiMonitoringAccordion from './AiMonitoringAccordion';
import {
  UPDATE_UPLOAD_SETTINGS,
  UPLOAD_SETTINGS,
  type UpdateUploadSettingsData,
  type UpdateUploadSettingsVars,
  type UploadSettings,
  type UploadSurface,
} from './queries';

interface Props {
  surface: UploadSurface;
  title: string;
  subtitle: string;
}

/**
 * Upload Settings (moved here from Admin) — one page per surface (Portals / Mobile App / mWeb):
 * max upload sizes, allowed formats, image crop resolution presets, sharp/FFmpeg
 * compression and AI image monitoring, all applied by the server upload path.
 */
export default function UploadSettingPage({ surface, title, subtitle }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<{ uploadSettings: UploadSettings }>(
    UPLOAD_SETTINGS,
    { variables: { surface }, fetchPolicy: 'cache-and-network' },
  );
  const [save, saveState] = useMutation<UpdateUploadSettingsData, UpdateUploadSettingsVars>(UPDATE_UPLOAD_SETTINGS);
  const [toast, setToast] = useState<string | null>(null);
  const [opError, setOpError] = useState<string | null>(null);

  const settings = data?.uploadSettings;

  const onSave = async (input: Record<string, unknown>) => {
    setOpError(null);
    try {
      await save({ variables: { surface, input } });
      setToast(t('admin.uploads.saved'));
      await refetch();
    } catch (saveError: unknown) {
      setOpError(errorMessage(saveError, t('uploads.common.saveFailed')));
    }
  };

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h5" component="h1" data-testid="upload-settings-title">{title}</Typography>
        <Typography variant="body2" sx={{
          color: "text.secondary"
        }}>
          {subtitle}
        </Typography>
      </Box>
      {error && <Alert severity="error">{error.message}</Alert>}
      {opError && <Alert severity="error" data-testid="upload-settings-error">{opError}</Alert>}
      {settings ? (
        <Stack spacing={1.5}>
          <SizesFormatsAccordion settings={settings} saving={saveState.loading} onSave={onSave} />
          <CropPresetsAccordion settings={settings} saving={saveState.loading} onSave={onSave} />
          <CompressionAccordion settings={settings} saving={saveState.loading} onSave={onSave} />
          <AiMonitoringAccordion settings={settings} saving={saveState.loading} onSave={onSave} />
        </Stack>
      ) : (
        loading && <Skeleton variant="rounded" height={320} />
      )}
      <Snackbar
        open={!!toast}
        autoHideDuration={3000}
        onClose={() => setToast(null)}
        message={toast ?? ''}
      />
    </Stack>
  );
}
