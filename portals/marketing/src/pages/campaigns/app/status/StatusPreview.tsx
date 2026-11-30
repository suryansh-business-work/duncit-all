import { Avatar, Box, Stack, Typography, type SxProps, type Theme } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import NoMedia from '../parts/NoMedia';
import PhoneFrame from '../parts/PhoneFrame';
import type { StatusContent } from '../queries';

const FULL: SxProps<Theme> = { display: 'block', width: '100%', height: '100%', objectFit: 'contain' };

/** The slide itself: a picture, or a video that can be played. */
function Media({ content: { media_url, media_type } }: Readonly<{ content: StatusContent }>) {
  const { t } = useTranslation();
  if (!media_url) return <NoMedia text={t('marketing.campaigns.status.noMedia')} />;
  if (media_type === 'IMAGE') return <Box component="img" src={media_url} alt={t('marketing.campaigns.app.pictureAlt')} sx={FULL} />;
  return (
    <Box component="video" src={media_url} controls muted playsInline aria-label={t('marketing.campaigns.status.videoLabel')} sx={FULL}>
      <track kind="captions" />
    </Box>
  );
}

/** A slide of the Duncit status, as a member sees it on the home screen. */
export default function StatusPreview({ content }: Readonly<{ content: StatusContent }>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('marketing.campaigns.app.preview')}>
      <PhoneFrame label={t('marketing.campaigns.status.previewLabel')}>
        <Stack sx={{ height: '100%', bgcolor: 'grey.900', color: 'common.white' }} data-testid="status-preview">
          <Stack spacing={1} sx={{ p: 1.5 }}>
            <Box aria-hidden sx={{ height: (theme) => theme.spacing(0.5), borderRadius: 1, bgcolor: 'common.white' }} />
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Avatar aria-hidden sx={{ width: 'auto', height: 'auto', p: 0.5, bgcolor: 'primary.main', color: 'primary.contrastText' }}>
                <AutoAwesomeIcon fontSize="small" />
              </Avatar>
              <Typography variant="subtitle2" component="p">
                {t('marketing.occasions.preview.appName')}
              </Typography>
            </Stack>
          </Stack>
          <Box sx={{ flex: 1, minHeight: 0 }}>
            <Media content={content} />
          </Box>
          {content.caption && (
            <Typography variant="body2" sx={{ p: 1.5, textAlign: 'center', wordBreak: 'break-word', maxHeight: (theme) => theme.spacing(16), overflow: 'auto' }}>
              {content.caption}
            </Typography>
          )}
          {content.link_url && (
            <Box sx={{ m: 1.5, p: 1, borderRadius: 8, bgcolor: 'primary.main', color: 'primary.contrastText', typography: 'button', textAlign: 'center' }}>{t('marketing.campaigns.status.seeMore')}</Box>
          )}
        </Stack>
      </PhoneFrame>
    </SectionCard>
  );
}
