import { Box, Card, CardContent, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { PodBannerTarget } from '../queries';

const PHOTO = 96;

/** The pod a banner will be made for: its photo, title, when, where and the fee — the words the banner will carry. */
export default function PodTargetCard({ target }: Readonly<{ target: PodBannerTarget }>) {
  const { t } = useTranslation();
  const [photo] = target.photo_urls;
  return (
    <Card variant="outlined" data-testid="pod-target-card">
      <CardContent>
        <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-start' }}>
          {photo && (
            <Box
              component="img"
              src={photo}
              alt={t('marketing.banners.podPhotoAlt', { vars: { title: target.title } })}
              sx={{ width: PHOTO, height: PHOTO, objectFit: 'cover', borderRadius: 1, flexShrink: 0, bgcolor: 'action.hover' }}
            />
          )}
          <Stack spacing={0.5} sx={{ minWidth: 0 }}>
            <Typography variant="subtitle1" component="p">
              {target.title}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {[target.club_name, target.city_name].filter(Boolean).join(' · ')}
            </Typography>
            <Typography variant="body2">{[target.weekday, target.date, target.time].filter(Boolean).join(' · ')}</Typography>
            <Typography variant="body2">{target.place}</Typography>
            <Typography variant="body2" sx={{ fontWeight: 'fontWeightBold' }}>
              {target.price}
            </Typography>
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}
