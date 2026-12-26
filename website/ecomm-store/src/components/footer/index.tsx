import { Box, Divider } from '@mui/material';
import { ThemeProvider, type Theme } from '@mui/material/styles';

import { useStoreT } from '../../i18n';
import { CONTENT_SX } from '../../theme/layout';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { NewsletterForm } from '../newsletter-form';
import { FooterBottom } from './FooterBottom';
import { FooterBrand } from './FooterBrand';
import { AboutColumn, HelpColumn, ShopColumn } from './FooterLinkColumns';
import { FooterColumn } from './FooterColumn';

export { POLICY_LINKS } from './policyLinks';

const GRID_COLUMNS = { xs: 'repeat(2, minmax(0, 1fr))', md: '1.6fr 1fr 1fr 1fr 1.6fr' } as const;

/** Every text colour the footer's own parts and forms ask the theme for, in white. */
const onInk = (outer: Theme): Theme => {
  const white = outer.palette.primary.contrastText;
  return { ...outer, palette: { ...outer.palette, text: { ...outer.palette.text, primary: white, secondary: white } } };
};

/** White words on ink; fields stay white with ink inside. */
const FOOTER_SX = {
  bgcolor: T.navBar,
  color: T.onBrand,
  // On a phone this is the room the floating bottom nav sits in, so it never covers the last links.
  pb: { xs: 12, md: 0 },
  '& :focus-visible': { outlineColor: T.onBrand },
  '& a.MuiLink-root': { py: '7px', width: 'fit-content', color: 'inherit' },
  '& .MuiButton-outlined, & .MuiButton-outlined:hover': { bgcolor: 'transparent', borderColor: 'transparent', color: 'inherit' },
  '& .MuiInputLabel-root, & .MuiInputLabel-root.Mui-focused': { color: 'inherit' },
  '& .MuiOutlinedInput-root': { color: T.ink },
  '& form .MuiButton-contained': { bgcolor: T.onBrand, color: T.navBar, minHeight: 52, '&:hover': { bgcolor: T.onBrand } },
} as const;

/**
 * The tagline, Shop, Help & Support, About and the newsletter; then the
 * copyright, accessibility and cookie controls and the payment marks.
 */
export function Footer() {
  const { t } = useStoreT();
  return (
    <ThemeProvider theme={onInk}>
      <Box component="footer" sx={FOOTER_SX}>
        <Box sx={{ ...CONTENT_SX, pt: { xs: '44px', md: '56px' }, pb: { xs: '24px', md: '32px' } }}>
          <Box sx={{ display: 'grid', columnGap: { xs: '20px', md: '40px' }, rowGap: '28px', gridTemplateColumns: GRID_COLUMNS }}>
            <FooterBrand />
            <ShopColumn />
            <HelpColumn />
            <AboutColumn />
            <FooterColumn title={t('ecommStore.footer.newsletterTitle')} wide>
              <NewsletterForm source="WEBSITE_FOOTER" />
            </FooterColumn>
          </Box>
          <Divider sx={{ mt: '40px', mb: '24px', borderColor: T.navBarHover }} />
          <FooterBottom />
        </Box>
      </Box>
    </ThemeProvider>
  );
}
