import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Paper, Stack } from '@mui/material';
import { notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { APP_PAGES, SAVE_APP_PAGE, type AppPagesData } from '../queries';
import { AppPageForm, toAppPageInput, type AppPageValues } from './app-page-form';
import PromoCaptionsStatus from './PromoCaptionsStatus';

/** Details: the words, the pictures and the promo video of one app's page on duncit.com/apps. */
export default function AppDetailsTab({ appId }: Readonly<{ appId: string }>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<AppPagesData>(APP_PAGES, { fetchPolicy: 'cache-and-network' });
  const [save, { loading: saving }] = useMutation(SAVE_APP_PAGE, { refetchQueries: [{ query: APP_PAGES }], awaitRefetchQueries: true });
  const [saveError, setSaveError] = useState<string | null>(null);
  const page = data?.appPages.find((row) => row.app_id === appId);

  const submit = async (values: AppPageValues) => {
    setSaveError(null);
    try {
      await save({ variables: { app_id: appId, input: toAppPageInput(values) } });
      notifySuccess(t('websiteApp.apps.page.saved'));
    } catch (failure) {
      setSaveError(parseApiError(failure, t('websiteApp.apps.page.saveFailed')));
    }
  };

  return (
    <QueryGuard
      loading={loading && !data}
      error={data ? undefined : error}
      errorText={t('websiteApp.apps.loadFailed')}
    >
      {() =>
        page ? (
          <Stack spacing={2}>
            <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
              <AppPageForm
                // A fresh save remounts the form onto what is stored now.
                key={page.updated_at ?? 'unsaved'}
                page={page}
                submitting={saving}
                errorMessage={saveError}
                onSubmit={submit}
              />
            </Paper>
            <PromoCaptionsStatus appId={appId} hasPromo={page.promo_video_url !== ''} />
          </Stack>
        ) : (
          <Alert severity="warning">{t('websiteApp.apps.unknownApp', { vars: { app: appId } })}</Alert>
        )
      }
    </QueryGuard>
  );
}
