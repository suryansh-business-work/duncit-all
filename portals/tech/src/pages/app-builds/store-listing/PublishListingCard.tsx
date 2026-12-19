import { useMutation } from '@apollo/client/react';
import { Button, Card, CardContent, Stack, Typography } from '@mui/material';
import { Send as SendIcon } from '@mui/icons-material';
import type { StoreListingPublishResult } from '@duncit/gql-types';
import { notify, notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import type { AppBuildPlatform } from '../queries';
import type { MobileApp } from '../../mobile-apps/queries';
import { PUBLISH_STORE_LISTING } from './queries';

interface Props {
  app: MobileApp;
  platform: AppBuildPlatform;
}

type Translate = ReturnType<typeof useTranslation>['t'];

/** What the store took, in words: the App Store may keep part of it for the next version. */
function outcomeOf(t: Translate, result: StoreListingPublishResult, store: string): { message: string; complete: boolean } {
  if (result.app_details_sent && result.version_details_sent) {
    return { message: t('tech.storeListing.publishedAll', { vars: { store } }), complete: true };
  }
  if (result.app_details_sent) return { message: t('tech.storeListing.publishedAppDetailsOnly'), complete: false };
  if (result.version_details_sent) return { message: t('tech.storeListing.publishedVersionOnly'), complete: false };
  return { message: t('tech.storeListing.publishedNothing'), complete: false };
}

/** Send the saved listing to the store now, without waiting for a release. Asks first: it changes the public store page. */
export default function PublishListingCard({ app, platform }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [publish, { loading }] = useMutation<{ publishStoreListing: StoreListingPublishResult }>(PUBLISH_STORE_LISTING);
  const ios = platform === 'IOS';
  const store = ios ? t('tech.storeListing.storeIos') : t('tech.storeListing.storeAndroid');
  const action = ios ? t('tech.storeListing.publishIos') : t('tech.storeListing.publishAndroid');

  const onPublish = async () => {
    const ok = await confirm({
      title: t('tech.storeListing.publishConfirmTitle', { vars: { app: app.name, store } }),
      message: t('tech.storeListing.publishConfirmMessage', { vars: { store } }),
      confirmLabel: action,
    });
    if (!ok) return;
    try {
      const result = (await publish({ variables: { app: app.app, platform } })).data?.publishStoreListing;
      if (!result) return;
      const outcome = outcomeOf(t, result, store);
      if (outcome.complete) notifySuccess(outcome.message);
      else notify(outcome.message, 'warning', 8000);
    } catch (error) {
      notifyError(parseApiError(error));
    }
  };

  return (
    <Card sx={{ maxWidth: 880, mt: 2 }} data-testid={`store-listing-publish-${platform.toLowerCase()}`}>
      <CardContent>
        <Stack spacing={1.5} sx={{ alignItems: 'flex-start' }}>
          <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700 }}>
            {t('tech.storeListing.publishTitle')}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {ios ? t('tech.storeListing.publishHintIos') : t('tech.storeListing.publishHintAndroid')}
          </Typography>
          <Button
            variant="contained"
            startIcon={<SendIcon />}
            onClick={onPublish}
            disabled={loading}
            data-testid="store-listing-publish"
          >
            {loading ? t('tech.storeListing.publishing') : action}
          </Button>
        </Stack>
      </CardContent>
    </Card>
  );
}
