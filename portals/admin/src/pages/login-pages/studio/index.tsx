import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, Skeleton, Snackbar, Typography } from '@mui/material';
import { MEMBER_INTRO_SLIDES_MAX, fromStudioLoginSlideUrls, toStudioLoginSlideUrls, type StudioLoginSlidesValues } from '@duncit/forms/schemas';
import { createLogger } from '@duncit/logs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/shell';
import type { StudioLoginApp } from '../apps';
import StudioLoginForm from './studio-login.form';
import { STUDIO_LOGIN_SLIDES, UPDATE_STUDIO_LOGIN_SLIDES, type StudioLoginSlidesData } from './queries';

const logger = createLogger('portal', 'admin');

/** Admin > Login Pages > a studio app: the pictures behind its three Getting started slides. */
export default function StudioLoginPage({ app, name }: Readonly<{ app: StudioLoginApp; name: string }>) {
  const { t } = useTranslation();
  const variables = { app };
  const { data, loading, error } = useQuery<StudioLoginSlidesData>(STUDIO_LOGIN_SLIDES, { variables, fetchPolicy: 'cache-and-network' });
  const [save, saveState] = useMutation(UPDATE_STUDIO_LOGIN_SLIDES, {
    refetchQueries: [{ query: STUDIO_LOGIN_SLIDES, variables }],
    awaitRefetchQueries: true,
  });
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const urls = data?.studioLoginSlides?.image_urls;
  const initialValues = useMemo(() => (urls ? fromStudioLoginSlideUrls(urls) : null), [urls]);

  const submit = async (values: StudioLoginSlidesValues) => {
    setSaveError(null);
    try {
      await save({ variables: { app, image_urls: toStudioLoginSlideUrls(values) } });
      setToast(t('admin.loginPages.saved'));
    } catch (error_) {
      logger.warn('login-pages', 'saveStudio', { app, error: error_ });
      setSaveError(parseApiError(error_));
    }
  };

  const body = () => {
    if (initialValues) {
      return (
        <StudioLoginForm
          intro={t('admin.loginPages.studioIntro', { vars: { app: name } })}
          emptyText={t('admin.loginPages.usingDefaults')}
          max={MEMBER_INTRO_SLIDES_MAX}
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
    <Card data-testid="studio-login-page">
      <CardContent>
        <Typography variant="subtitle1" component="h2" sx={{ mb: 1 }}>
          {t('admin.loginPages.studioTitle')}
        </Typography>
        {body()}
      </CardContent>
      <Snackbar open={!!toast} autoHideDuration={3000} onClose={() => setToast(null)} message={toast} />
    </Card>
  );
}
