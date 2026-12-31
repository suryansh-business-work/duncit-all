import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, Skeleton, Snackbar, Typography } from '@mui/material';
import { createLogger } from '@duncit/logs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/shell';
import type { StudioLoginApp } from '../apps';
import DuncitLoginForm from '../duncit/duncit-login.form';
import { toDuncitLoginValues } from '../duncit/duncit-login.schema';
import type { DuncitLoginValues } from '../duncit/duncit-login.types';
import { STUDIO_LOGIN_BACKGROUND, UPDATE_STUDIO_LOGIN_BACKGROUND, type StudioLoginBackgroundData } from './queries';

const logger = createLogger('portal', 'admin');

/** Admin > Login Pages > a studio app: the image or video behind its sign-in screens. */
export default function StudioLoginBackgroundCard({ app, name }: Readonly<{ app: StudioLoginApp; name: string }>) {
  const { t } = useTranslation();
  const variables = { app };
  const { data, loading, error } = useQuery<StudioLoginBackgroundData>(STUDIO_LOGIN_BACKGROUND, { variables, fetchPolicy: 'cache-and-network' });
  const [save, saveState] = useMutation(UPDATE_STUDIO_LOGIN_BACKGROUND, {
    refetchQueries: [{ query: STUDIO_LOGIN_BACKGROUND, variables }],
    awaitRefetchQueries: true,
  });
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const saved = data?.studioLoginBackground;
  const initialValues = useMemo(() => (saved ? toDuncitLoginValues(saved) : null), [saved]);

  const submit = async (values: DuncitLoginValues) => {
    setSaveError(null);
    try {
      await save({ variables: { app, input: values } });
      setToast(t('admin.loginPages.saved'));
    } catch (error_) {
      logger.warn('login-pages', 'saveStudioBackground', { app, error: error_ });
      setSaveError(parseApiError(error_));
    }
  };

  const body = () => {
    if (initialValues) {
      return (
        <DuncitLoginForm
          hint={t('admin.loginPages.backgroundHint', { vars: { app: name } })}
          initialValues={initialValues}
          saving={saveState.loading}
          error={saveError}
          onSubmit={submit}
        />
      );
    }
    if (loading) return <Skeleton variant="rounded" height={120} />;
    return <Alert severity="error">{error ? parseApiError(error) : t('admin.loginPages.loadFailed')}</Alert>;
  };

  return (
    <Card data-testid="studio-login-background">
      <CardContent>
        <Typography variant="subtitle1" component="h2" sx={{ mb: 1 }}>
          {t('admin.loginPages.backgroundTitle')}
        </Typography>
        {body()}
      </CardContent>
      <Snackbar open={!!toast} autoHideDuration={3000} onClose={() => setToast(null)} message={toast} />
    </Card>
  );
}
