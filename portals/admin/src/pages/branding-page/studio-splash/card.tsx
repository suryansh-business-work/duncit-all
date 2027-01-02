import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Skeleton, Snackbar, Stack, Typography } from '@mui/material';
import { createLogger } from '@duncit/logs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/shell';
import type { StudioLoginApp } from '../../login-pages/apps';
import StudioSplashForm from './studio-splash.form';
import { toStudioSplashValues } from './studio-splash.schema';
import type { StudioSplashValues } from './studio-splash.types';
import { STUDIO_SPLASH, UPDATE_STUDIO_SPLASH, type StudioSplashData } from './queries';

const logger = createLogger('portal', 'admin');

/** One studio app's boot splash: loaded, edited and saved on its own. */
export default function StudioSplashCard({ app, name }: Readonly<{ app: StudioLoginApp; name: string }>) {
  const { t } = useTranslation();
  const variables = { app };
  const { data, loading, error } = useQuery<StudioSplashData>(STUDIO_SPLASH, { variables, fetchPolicy: 'cache-and-network' });
  const [save, saveState] = useMutation(UPDATE_STUDIO_SPLASH, {
    refetchQueries: [{ query: STUDIO_SPLASH, variables }],
    awaitRefetchQueries: true,
  });
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const saved = data?.studioSplash;
  const initialValues = useMemo(() => (saved ? toStudioSplashValues(saved) : null), [saved]);

  const submit = async (values: StudioSplashValues) => {
    setSaveError(null);
    try {
      await save({ variables: { app, input: values } });
      setToast(t('admin.branding.saved'));
    } catch (error_) {
      logger.warn('branding', 'saveStudioSplash', { app, error: error_ });
      setSaveError(parseApiError(error_));
    }
  };

  const body = () => {
    if (initialValues) {
      return <StudioSplashForm initialValues={initialValues} saving={saveState.loading} error={saveError} onSubmit={submit} />;
    }
    if (loading) return <Skeleton variant="rounded" height={120} />;
    return <Alert severity="error">{error ? parseApiError(error) : t('admin.branding.studioSplashLoadFailed')}</Alert>;
  };

  return (
    <Stack spacing={1.5} data-testid="studio-splash-card">
      <Typography variant="subtitle1" component="h3">
        {name}
      </Typography>
      {body()}
      <Snackbar open={!!toast} autoHideDuration={3000} onClose={() => setToast(null)} message={toast} />
    </Stack>
  );
}
