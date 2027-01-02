import { Box, Typography } from '@mui/material';

import { useStoreSettings } from '../../app/providers/StoreSettingsProvider';
import { CONTENT_SX, GUTTER } from '../../theme/layout';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { DeliverToPill } from '../DeliverToPill';
import { SmartLink } from '../SmartLink';

/** Room at both ends, so the centred line never runs under the delivery pin. */
const STRIP_SX = { ...CONTENT_SX, position: 'relative', px: { xs: '48px', md: '260px' }, py: '8px', textAlign: 'center' } as const;

const PIN_SX = { position: 'absolute', right: { xs: 4, md: GUTTER.md }, top: '50%', transform: 'translateY(-50%)' } as const;

/**
 * The one-line strip above the header: the operator's notice (free delivery, a
 * sale), with where the shopper's orders go at its end. While an occasion is
 * on, its own line takes the strip regardless of the announcement switch; being
 * a notice rather than a promotion, it carries no link.
 */
export function AnnouncementBar() {
  const { announcement_enabled: enabled, announcement_text: text, announcement_link: link, active_occasion: occasion } = useStoreSettings();
  const occasionText = occasion?.announcement_text.trim() ?? '';
  const regularText = enabled ? text.trim() : '';
  const shown = occasionText || regularText;
  const to = occasionText ? '' : link;
  return (
    <Box sx={{ bgcolor: T.soft, color: T.ctaInk }}>
      <Box sx={STRIP_SX}>
        <Typography sx={{ minHeight: 16, fontWeight: 700, fontSize: '0.8125rem', lineHeight: '16px' }} data-testid={shown ? 'announcement-bar' : undefined}>
          {to && shown ? (
            <SmartLink to={to} color="inherit" underline="always">
              {shown}
            </SmartLink>
          ) : (
            shown
          )}
        </Typography>
        <Box sx={PIN_SX}>
          <DeliverToPill />
        </Box>
      </Box>
    </Box>
  );
}
