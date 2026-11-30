import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Box, Card, CardContent, Skeleton, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { AttachmentUploadField } from '@duncit/media-picker';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { STORE_LISTING, UPDATE_STORE_LISTING } from '../../app-builds/store-listing/queries';
import { LISTING_LIMITS, type StoreListing } from '../../app-builds/store-listing/store-listing.types';

/** Same folder as the store images, where the server already fetches them from. */
const FOLDER = '/store-listing';

function ScreensForm({ stored }: Readonly<{ stored: string[] }>) {
  const { t } = useTranslation();
  const [screens, setScreens] = useState(stored);
  const [save, { loading }] = useMutation(UPDATE_STORE_LISTING);
  const onSave = async () => {
    try {
      await save({ variables: { input: { website_screenshots: screens } } });
      notifySuccess(t('tech.storeListing.saved'));
    } catch (err) {
      notifyError(parseApiError(err));
    }
  };
  return (
    <Stack spacing={1.5}>
      <AttachmentUploadField
        value={screens}
        onChange={setScreens}
        folder={FOLDER}
        max={LISTING_LIMITS.play_screenshots}
        label={t('tech.storeListing.websiteScreenshots')}
        accept="image/png,image/jpeg"
        surface="PORTALS"
        buttonLabel={t('tech.storeListing.upload')}
      />
      <Box>
        <DuncitButton variant="contained" loading={loading} onClick={onSave}>
          {t('techMobile.save')}
        </DuncitButton>
      </Box>
    </Stack>
  );
}

/** The raw app screens the public websites play. The public application's only: never a store's, never Duncit CRM's. */
export default function WebsiteScreensCard() {
  const { t } = useTranslation();
  const { data, error } = useQuery<{ storeListing: StoreListing }>(STORE_LISTING, { fetchPolicy: 'cache-and-network' });
  return (
    <Card data-testid="website-screens">
      <CardContent>
        <Stack spacing={1}>
          <Typography variant="subtitle1" component="h2">
            {t('tech.storeListing.sectionWebsites')}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('tech.storeListing.websiteScreenshotsHint')}
          </Typography>
          {error && <Alert severity="error">{parseApiError(error)}</Alert>}
          {!data && !error && <Skeleton height={120} />}
          {data && <ScreensForm stored={data.storeListing.website_screenshots} />}
        </Stack>
      </CardContent>
    </Card>
  );
}
