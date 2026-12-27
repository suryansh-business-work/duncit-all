import { Box, Typography } from '@mui/material';

import { useStoreSettings } from '../../app/providers/StoreSettingsProvider';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { SmartLink } from '../SmartLink';

/**
 * The operator's one-line strip above the header: free delivery, a sale, a
 * notice. While an occasion is on, its own line takes the strip regardless of
 * the announcement switch; being a notice rather than a promotion, it carries
 * no link.
 */
export function AnnouncementBar() {
  const { announcement_enabled: enabled, announcement_text: text, announcement_link: link, active_occasion: occasion } = useStoreSettings();
  const occasionText = occasion?.announcement_text.trim() ?? '';
  const regularText = enabled ? text.trim() : '';
  const shown = occasionText || regularText;
  if (!shown) return null;
  const to = occasionText ? '' : link;
  return (
    <Box sx={{ bgcolor: T.navBar, color: T.onBrand, px: '20px', py: '9px', textAlign: 'center' }} data-testid="announcement-bar">
      <Typography sx={{ fontWeight: 600, fontSize: { xs: '0.875rem', md: '0.9375rem' }, lineHeight: 1.5 }}>
        {to ? (
          <SmartLink to={to} color="inherit" underline="always">
            {shown}
          </SmartLink>
        ) : (
          shown
        )}
      </Typography>
    </Box>
  );
}
