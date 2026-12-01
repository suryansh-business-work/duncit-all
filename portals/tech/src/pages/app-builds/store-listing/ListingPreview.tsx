import { Avatar, Box, Card, CardContent, Stack, Typography } from '@mui/material';
import { useWatch, type Control } from 'react-hook-form';
import { useTranslation } from '@duncit/shell';
import type { AppBuildPlatform } from '../queries';
import type { StoreListingValues } from './store-listing.types';

interface Props {
  control: Control<StoreListingValues>;
  platform: AppBuildPlatform;
}

/** Roughly what the store shows, from what is in the form now — saved or not. */
export default function ListingPreview({ control, platform }: Readonly<Props>) {
  const { t } = useTranslation();
  // Watched with nothing named: every field, as the form holds them now.
  const values = useWatch({ control }) as StoreListingValues;
  const apple = platform === 'IOS';
  const line = apple ? values.subtitle : values.short_description;
  const screenshots = apple ? values.iphone_screenshots : values.android_phone_screenshots;
  return (
    <Card variant="outlined" data-testid="store-listing-preview">
      <CardContent>
        <Stack spacing={2}>
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
            <Avatar variant="rounded" src={values.android_icon} alt="" sx={{ width: 64, height: 64 }} />
            <Box>
              <Typography variant="h6" component="h3">
                {values.name || t('techMobile.none')}
              </Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {line}
              </Typography>
            </Box>
          </Stack>
          <Stack direction="row" spacing={1} sx={{ overflowX: 'auto' }}>
            {screenshots.map((url, index) => (
              <Box
                key={url}
                component="img"
                src={url}
                alt={t('techMobile.previewScreenshot', { vars: { number: String(index + 1) } })}
                sx={{ height: 240, borderRadius: 1 }}
              />
            ))}
          </Stack>
          <Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>
            {values.description}
          </Typography>
        </Stack>
      </CardContent>
    </Card>
  );
}
