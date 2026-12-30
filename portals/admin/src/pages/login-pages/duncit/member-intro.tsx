import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, Skeleton, Snackbar, Typography } from '@mui/material';
import {
  MEMBER_INTRO_SLIDES_MAX,
  fromStudioLoginSlideUrls,
  toStudioLoginSlideUrls,
  type StudioLoginSlidesValues,
} from '@duncit/forms/schemas';
import { createLogger } from '@duncit/logs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/shell';
import StudioLoginForm from '../studio/studio-login.form';
import { MEMBER_INTRO_SLIDES, UPDATE_MEMBER_INTRO_SLIDES, type MemberIntroSlidesData } from './queries';

const logger = createLogger('portal', 'admin');

/** Admin > Login Pages > Duncit app: the pictures behind the three first-visit intro slides. */
export default function MemberIntroCard() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<MemberIntroSlidesData>(MEMBER_INTRO_SLIDES, { fetchPolicy: 'cache-and-network' });
  const [save, saveState] = useMutation(UPDATE_MEMBER_INTRO_SLIDES, {
    refetchQueries: [{ query: MEMBER_INTRO_SLIDES }],
    awaitRefetchQueries: true,
  });
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const urls = data?.memberIntroSlides;
  const initialValues = useMemo(() => (urls ? fromStudioLoginSlideUrls(urls) : null), [urls]);

  const submit = async (values: StudioLoginSlidesValues) => {
    setSaveError(null);
    try {
      await save({ variables: { image_urls: toStudioLoginSlideUrls(values) } });
      setToast(t('admin.loginPages.saved'));
    } catch (error_) {
      logger.warn('login-pages', 'saveMemberIntro', { error: error_ });
      setSaveError(parseApiError(error_));
    }
  };

  const body = () => {
    if (initialValues) {
      return (
        <StudioLoginForm
          intro={t('admin.loginPages.introSlidesHint')}
          emptyText={t('admin.loginPages.introSlidesEmpty')}
          max={MEMBER_INTRO_SLIDES_MAX}
          testId="member-intro"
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
    <Card data-testid="member-intro-card">
      <CardContent>
        <Typography variant="subtitle1" component="h2" sx={{ mb: 1 }}>
          {t('admin.loginPages.introSlidesTitle')}
        </Typography>
        {body()}
      </CardContent>
      <Snackbar open={!!toast} autoHideDuration={3000} onClose={() => setToast(null)} message={toast} />
    </Card>
  );
}
