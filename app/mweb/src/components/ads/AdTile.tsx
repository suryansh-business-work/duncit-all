import type { KeyboardEvent } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import AdMedia from './AdMedia';
import { STORY_RING_GRADIENT } from '../../pages/home-page/HomeStatusTile';
import { sponsoredLabel } from './adClick';
import type { PublicAd } from './useActiveAds';
import { useTranslation } from '../../i18n/useTranslation';

/**
 * A sponsored story in HomeStatusTile's own shape (72px wide, the same 64px ring
 * and label line). "Sponsored" sits across the foot of the ring; an ad with no
 * title carries it as its label instead, so it is said once either way.
 *
 * Tapping it opens the ad AS A STORY — it never leaves for the advertiser's
 * page. A tile in a story rail promises a story; the landing page, when the ad
 * has one, is offered as "Open details" at the bottom of that story.
 */
export default function AdTile({ ad, onOpen }: Readonly<{ ad: PublicAd; onOpen: () => void }>) {
  const { t } = useTranslation();
  return (
    <Stack
      data-testid="ad-tile"
      role="button"
      tabIndex={0}
      aria-label={sponsoredLabel(t, ad)}
      onClick={onOpen}
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen();
        }
      }}
      spacing={1}
      sx={{
        alignItems: "center",
        width: 72,
        flex: '0 0 auto',
        cursor: 'pointer',
        overflow: 'visible'
      }}>
      <Box sx={{ position: 'relative' }}>
        <Box sx={{ width: 64, height: 64, borderRadius: '50%', p: '2px', background: STORY_RING_GRADIENT }}>
          <Box
            sx={{
              width: '100%',
              height: '100%',
              borderRadius: '50%',
              overflow: 'hidden',
              border: '2px solid',
              borderColor: 'background.default',
              bgcolor: 'background.paper',
            }}
          >
            <AdMedia ad={ad} />
          </Box>
        </Box>
        {ad.ad_title ? (
          <Typography
            component="span"
            variant="caption"
            data-testid="ad-tile-sponsored"
            sx={{
              position: 'absolute',
              left: '50%',
              bottom: -6,
              transform: 'translateX(-50%)',
              px: 0.5,
              borderRadius: 1,
              whiteSpace: 'nowrap',
              fontWeight: 600,
              color: 'common.white',
              bgcolor: 'rgba(0,0,0,0.75)',
            }}
          >
            {t('mweb.ads.sponsored')}
          </Typography>
        ) : null}
      </Box>
      <Typography
        variant="caption"
        data-testid={ad.ad_title ? undefined : 'ad-tile-sponsored'}
        sx={{
          width: '100%',
          fontSize: 12,
          lineHeight: '16px',
          textAlign: 'center',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {ad.ad_title || t('mweb.ads.sponsored')}
      </Typography>
    </Stack>
  );
}
