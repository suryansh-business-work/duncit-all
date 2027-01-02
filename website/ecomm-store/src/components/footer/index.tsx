import { Box, Divider, Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';

import { useStoreSettings } from '../../app/providers/StoreSettingsProvider';
import { useStoreT } from '../../i18n';
import { CONTENT_SX } from '../../theme/layout';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { AuditNotice } from './AuditNotice';
import { FooterBottom } from './FooterBottom';
import { FooterBrand } from './FooterBrand';
import { DuncitColumn, HelpColumn, ShopColumn } from './FooterLinkColumns';
import { FooterMore } from './FooterMore';
import { FooterNewsletter } from './FooterNewsletter';
import { FooterSocial } from './FooterSocial';

export { POLICY_LINKS } from './policyLinks';

const GRID_SX = {
  display: 'grid',
  gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'minmax(0, 2fr) repeat(3, minmax(0, 1fr))' },
  gap: '28px',
} as const;

/** Ink on a cream stage. */
const FOOTER_SX = {
  bgcolor: T.brandTint,
  color: T.ink,
  // On a phone this is the room the floating bottom nav sits in, so it never covers the last links.
  pb: { xs: 12, md: 0 },
  '& a.MuiLink-root': { display: 'flex', alignItems: 'center', minHeight: 32, width: 'fit-content', color: 'inherit', fontSize: '0.875rem' },
  '& section > h2': { color: T.ctaInk },
  '& .MuiButton-outlined, & .MuiButton-outlined:hover': { bgcolor: 'transparent', borderColor: 'transparent', color: 'inherit' },
} as const;

/** "© 2027 Duncit Pet Store". */
function Copyright() {
  const { t } = useStoreT();
  const { store_name: storeName } = useStoreSettings();
  const dates = useDateFormat();
  return (
    <Typography sx={{ fontSize: '0.8125rem', color: T.muted }}>
      {t('ecommStore.footer.copyright', { vars: { year: dates.now().getFullYear(), name: storeName } })}
    </Typography>
  );
}

/**
 * The logo and tagline beside Shop, Help and Duncit, then the copyright. Under
 * them: the newsletter, every other page of the store, the social pages, the
 * accessibility and cookie controls and the payment marks.
 */
export function Footer() {
  return (
    <Box component="footer" sx={FOOTER_SX}>
      <Box sx={{ ...CONTENT_SX, px: { xs: '16px', md: '80px' }, pt: { xs: '32px', md: '64px' }, pb: '24px' }}>
        <Stack sx={{ gap: '32px' }}>
          <Box sx={GRID_SX}>
            <FooterBrand />
            <ShopColumn />
            <HelpColumn />
            <DuncitColumn />
          </Box>
          <Copyright />
          <Divider sx={{ borderColor: T.border }} />
          <FooterNewsletter />
          <FooterMore />
          <FooterSocial />
          <FooterBottom />
        </Stack>
        <AuditNotice />
      </Box>
    </Box>
  );
}
