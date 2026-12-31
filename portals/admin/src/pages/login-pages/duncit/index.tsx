import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, Skeleton, Snackbar, Stack, Typography } from '@mui/material';
import { createLogger } from '@duncit/logs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/shell';
import DuncitLoginForm from './duncit-login.form';
import { toDuncitLoginValues } from './duncit-login.schema';
import type { DuncitLoginValues } from './duncit-login.types';
import { DUNCIT_LOGIN_PAGE, UPDATE_DUNCIT_LOGIN_PAGE, type DuncitLoginPageData } from './queries';

const logger = createLogger('portal', 'admin');

/** Admin > Login Pages > Duncit app: the member app's login backdrop (Branding's fields). */
export default function DuncitLoginPage() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<DuncitLoginPageData>(DUNCIT_LOGIN_PAGE, { fetchPolicy: 'cache-and-network' });
  // Branding is a singleton with no id, so the page re-reads its own query.
  const [save, saveState] = useMutation(UPDATE_DUNCIT_LOGIN_PAGE, {
    refetchQueries: [{ query: DUNCIT_LOGIN_PAGE }],
    awaitRefetchQueries: true,
  });
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const branding = data?.branding;
  const initialValues = useMemo(() => (branding ? toDuncitLoginValues(branding) : null), [branding]);

  const submit = async (values: DuncitLoginValues) => {
    setSaveError(null);
    try {
      await save({ variables: { input: values } });
      setToast(t('admin.loginPages.saved'));
    } catch (error_) {
      logger.warn('login-pages', 'saveDuncit', { error: error_ });
      setSaveError(parseApiError(error_));
    }
  };

  const body = () => {
    if (initialValues) return <DuncitLoginForm hint={t('admin.branding.loginBackgroundHint')} initialValues={initialValues} saving={saveState.loading} error={saveError} onSubmit={submit} />;
    if (loading) return <Skeleton variant="rounded" height={120} />;
    return <Alert severity="error">{error ? parseApiError(error) : t('admin.loginPages.loadFailed')}</Alert>;
  };

  return (
    <Card data-testid="duncit-login-page">
      <CardContent>
        <Stack spacing={0.5} sx={{ mb: 2 }}>
          <Typography variant="subtitle1" component="h2">
            {t('admin.branding.loginBackground')}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('admin.branding.loginBackgroundSubtitle')}
          </Typography>
        </Stack>
        {body()}
      </CardContent>
      <Snackbar open={!!toast} autoHideDuration={3000} onClose={() => setToast(null)} message={toast} />
    </Card>
  );
}
