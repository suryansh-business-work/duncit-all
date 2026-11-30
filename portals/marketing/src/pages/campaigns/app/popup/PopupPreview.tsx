import { Box, Paper, Stack, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import NoMedia from '../parts/NoMedia';
import PhoneFrame from '../parts/PhoneFrame';
import type { PopupContent } from '../queries';

/** The picture, with the close button over its corner. */
function Picture({ content: { image_url, close_button_enabled } }: Readonly<{ content: PopupContent }>) {
  const { t } = useTranslation();
  return (
    <Box sx={{ position: 'relative' }}>
      {image_url ? (
        <Box component="img" src={image_url} alt={t('marketing.campaigns.app.pictureAlt')} sx={{ display: 'block', width: '100%', maxHeight: (theme) => theme.spacing(44), objectFit: 'cover' }} />
      ) : (
        <NoMedia text={t('marketing.campaigns.popup.noPicture')} />
      )}
      {close_button_enabled && (
        <Box aria-hidden data-testid="popup-close" sx={{ position: 'absolute', top: 0, right: 0, m: 1, p: 0.5, display: 'grid', borderRadius: '50%', bgcolor: 'grey.900', color: 'common.white' }}>
          <CloseIcon fontSize="small" />
        </Box>
      )}
    </Box>
  );
}

/** A popup over the app, as a member sees it when they open it. */
export default function PopupPreview({ content }: Readonly<{ content: PopupContent }>) {
  const { t } = useTranslation();
  const { cta_label, close_button_enabled } = content;
  const below = Boolean(cta_label) || !close_button_enabled;

  return (
    <SectionCard title={t('marketing.campaigns.app.preview')}>
      <PhoneFrame label={t('marketing.campaigns.popup.previewLabel')}>
        <Box sx={{ height: '100%', display: 'grid', alignItems: 'center', p: 2, bgcolor: 'grey.700' }}>
          <Paper sx={{ overflow: 'hidden', borderRadius: 2 }} data-testid="popup-preview">
            <Picture content={content} />
            {below && (
              <Stack spacing={1} sx={{ p: 1.5, textAlign: 'center' }}>
                {cta_label && <Box sx={{ p: 1, borderRadius: 1, bgcolor: 'primary.main', color: 'primary.contrastText', typography: 'button', wordBreak: 'break-word' }}>{cta_label}</Box>}
                {!close_button_enabled && (
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    {t('marketing.campaigns.popup.tapAnywhere')}
                  </Typography>
                )}
              </Stack>
            )}
          </Paper>
        </Box>
      </PhoneFrame>
    </SectionCard>
  );
}
