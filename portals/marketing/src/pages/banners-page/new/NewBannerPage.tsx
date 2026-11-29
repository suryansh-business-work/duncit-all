import { useNavigate } from 'react-router';
import { useMutation } from '@apollo/client/react';
import { Alert, Paper, Stack } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { DuncitButton } from '@duncit/buttons';
import { notify } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { PageHeader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import { canEditCreative } from '../../media-library-page/roles';
import BannerForm, { blankBannerValues, toBannerInput, type BannerFormValues } from '../banner-form';
import { CREATE_POD_BANNER, type PodBanner } from '../queries';

const LIST_PATH = '/studio/banners';

/** Make a banner for a pod: find the pod, choose the size, look and images, and the server draws it. */
export default function NewBannerPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useUserData();
  const [create, { loading, error }] = useMutation<{ createPodBanner: PodBanner }>(CREATE_POD_BANNER);

  const submit = async (values: BannerFormValues) => {
    try {
      const made = (await create({ variables: { input: toBannerInput(values) } })).data?.createPodBanner;
      if (!made) return;
      notify(t('marketing.banners.made', { vars: { name: made.name } }), 'success');
      navigate(`${LIST_PATH}/${made.id}`);
    } catch {
      // The server's reason is shown above the form, which keeps every choice for another try.
    }
  };

  return (
    <Stack spacing={2} sx={{ p: 2 }} data-testid="new-banner-page">
      <PageHeader
        title={t('marketing.banners.newTitle')}
        subtitle={t('marketing.banners.newSubtitle')}
        actions={
          <DuncitButton startIcon={<ArrowBackIcon />} onClick={() => navigate(LIST_PATH)} data-testid="new-banner-back">
            {t('marketing.banners.back')}
          </DuncitButton>
        }
      />
      {canEditCreative(user?.roles) ? (
        <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
          <Stack spacing={2}>
            {error && (
              <Alert severity="error" role="alert" data-testid="new-banner-error">
                {parseApiError(error)}
              </Alert>
            )}
            <BannerForm mode="create" defaultValues={blankBannerValues()} busy={loading} onSubmit={(values) => fireAndForget(submit(values), logs.portal.marketing, 'banners', 'createPodBanner')} />
          </Stack>
        </Paper>
      ) : (
        <Alert severity="info" data-testid="banners-not-allowed">
          {t('marketing.banners.notAllowed')}
        </Alert>
      )}
    </Stack>
  );
}
