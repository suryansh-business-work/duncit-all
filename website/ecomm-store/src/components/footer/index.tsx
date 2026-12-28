import { Box, Divider } from '@mui/material';
import { ThemeProvider, type Theme } from '@mui/material/styles';

import { CONTENT_SX } from '../../theme/layout';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { FooterBottom } from './FooterBottom';
import { FooterBrand } from './FooterBrand';
import { AboutColumn, HelpColumn, PetsColumn, ShopColumn } from './FooterLinkColumns';
import { FooterSocial } from './FooterSocial';

export { POLICY_LINKS } from './policyLinks';

const GRID_COLUMNS = { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' } as const;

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
 * The tagline, the newsletter and the pets; Shop, Shop by pet, Help & Support and
 * About; then the social pages, the copyright, accessibility and cookie
 * controls and the payment marks.
 */
export function Footer() {
  return (
    <ThemeProvider theme={onInk}>
      <Box component="footer" sx={FOOTER_SX}>
        <Box sx={{ ...CONTENT_SX, pt: { xs: '44px', md: '56px' }, pb: { xs: '24px', md: '32px' } }}>
          <FooterBrand />
          <Box sx={{ display: 'grid', columnGap: { xs: '20px', md: '40px' }, rowGap: '32px', gridTemplateColumns: GRID_COLUMNS, borderTop: 1, borderColor: T.navBarHover, pt: { xs: '32px', md: '44px' }, mb: '36px' }}>
            <ShopColumn />
            <PetsColumn />
            <HelpColumn />
            <AboutColumn />
          </Box>
          <FooterSocial />
          <Divider sx={{ mt: '32px', mb: '24px', borderColor: T.navBarHover }} />
          <FooterBottom />
        </Box>
      </Box>
    </ThemeProvider>
  );
}
