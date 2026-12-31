import type { KeyboardEvent } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import AdMedia from './AdMedia';
import { sponsoredLabel } from './adClick';
import type { PublicAd } from './useActiveAds';
import { useTranslation } from '../../i18n/useTranslation';

/**
 * A sponsored tile shaped exactly like HomeStatusTile (72px wide with a 64px
 * circle) so it sits in the status rail, plus a "Sponsored" badge over
 * the foot of the circle — outside its clip, so the whole word can be read.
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
        <Box
          sx={{
            width: 64,
            height: 64,
            borderRadius: '50%',
            overflow: 'hidden',
            position: 'relative',
            border: 1,
            borderColor: 'divider',
            bgcolor: 'background.paper',
          }}
        >
          <AdMedia ad={ad} />
        </Box>
        <Typography
          component="span"
          variant="caption"
          data-testid="ad-tile-sponsored"
          sx={{
            position: 'absolute',
            left: '50%',
            bottom: 0,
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
      </Box>
      <Typography
        variant="caption"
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
        {ad.ad_title ?? t('mweb.ads.sponsored')}
      </Typography>
    </Stack>
  );
}
