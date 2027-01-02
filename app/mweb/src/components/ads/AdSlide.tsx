import { Box, Chip, Stack, Typography } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { DuncitButton } from '@duncit/buttons';
import { MEDIA_SCRIM } from '@duncit/utils';
import AdMedia from './AdMedia';
import { openAdLink } from './adClick';
import type { PublicAd } from './useActiveAds';
import { useTranslation } from '../../i18n/useTranslation';
import { mediaScrimSx } from '../../theme/mediaScrim';
import { AIRY } from '../ui-standard/layout';

/** A full-viewport sponsored slide for the Explore reel: cover media with a
 * bottom gradient carrying the Sponsored chip, title and an optional
 * "Learn more" CTA when the ad has a landing page. */
export default function AdSlide({ ad }: Readonly<{ ad: PublicAd }>) {
  const { t } = useTranslation();
  return (
    <Box data-testid="ad-slide" sx={{ position: 'relative', height: '100%', width: '100%', bgcolor: 'common.black' }}>
      <Box sx={{ position: 'absolute', inset: 0 }}>
        <AdMedia ad={ad} />
      </Box>
      <Stack
        spacing={1}
        sx={{
          alignItems: "flex-start",
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          px: AIRY.gutter,
          pb: 'calc(env(safe-area-inset-bottom) + 24px)',
          ...mediaScrimSx('bottom'),
          color: 'common.white'
        }}>
        <Chip
          label={t('mweb.ads.sponsored')}
          size="small"
          sx={{ height: 20, fontSize: 10.5, fontWeight: 600, color: 'common.white', bgcolor: MEDIA_SCRIM.chip }}
        />
        {ad.ad_title && (
          <Typography variant="h6" sx={{ fontWeight: 600, lineHeight: 1.2 }}>
            {ad.ad_title}
          </Typography>
        )}
        {ad.redirect_url && (
          <DuncitButton
            data-testid="ad-slide-learn-more"
            variant="contained"
            size="small"
            endIcon={<OpenInNewIcon />}
            onClick={() => openAdLink(ad.redirect_url)}
            sx={{ fontWeight: 600, borderRadius: 999 }}
          >
            {t('mweb.ads.learnMore')}
          </DuncitButton>
        )}
      </Stack>
    </Box>
  );
}
