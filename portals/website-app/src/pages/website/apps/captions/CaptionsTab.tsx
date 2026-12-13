import { useSearchParams } from 'react-router';
import { Alert, MenuItem, Paper, Stack, TextField } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { QueryGuard } from '@duncit/ui';
import CaptionVideoPanel from './CaptionVideoPanel';
import { useCaptionVideos } from './useCaptionVideos';

/** Subtitles: pick one of the app's videos, then read, correct or remake its English and Hindi lines. */
export default function CaptionsTab({ appId }: Readonly<{ appId: string }>) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const { options, loading, error } = useCaptionVideos(appId);
  const selected = options.find((option) => option.value === params.get('video')) ?? options[0];

  const pick = (value: string) => {
    const next = new URLSearchParams(params);
    next.set('video', value);
    setParams(next, { replace: true });
  };

  return (
    <QueryGuard
      loading={loading}
      error={error}
      errorText={t('websiteApp.apps.captions.loadFailed')}
    >
      {() =>
        selected ? (
          <Stack spacing={2}>
            <Paper variant="outlined" sx={{ p: 2 }}>
              <TextField select fullWidth size="small" label={t('websiteApp.apps.captions.video')} value={selected.value} onChange={(event) => pick(event.target.value)}>
                {options.map((option) => (
                  <MenuItem key={option.value} value={option.value}>
                    {option.label}
                  </MenuItem>
                ))}
              </TextField>
            </Paper>
            <CaptionVideoPanel key={selected.value} owner={selected.owner} />
          </Stack>
        ) : (
          <Alert severity="info">{t('websiteApp.apps.captions.noVideos')}</Alert>
        )
      }
    </QueryGuard>
  );
}
