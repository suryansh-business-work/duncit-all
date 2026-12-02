import { useNavigate } from 'react-router';
import { Box, Stack, Typography } from '@mui/material';
import { HOME_REFRESH_EVENT } from './queries';
import { useTranslation } from '../../i18n/useTranslation';

interface HeaderBrandProps {
  /** Admin › Branding › mWeb logo; when set it is the brand, else the bundled wordmark. */
  logoUrl?: string | null;
  /** Names the wordmark for a screen reader (branding app_name). */
  appName?: string | null;
  /** Branding › Home header tagline; nothing shows under the wordmark without one. */
  tagline?: string | null;
}

/**
 * The Duncit logo art's own letterforms, white on transparent, painted in the
 * text colour through a mask — the logo itself never changes, only its colour
 * follows the theme (ink on dark and light grounds alike). It stands in until
 * the admin sets a logo (mweb_logo_url) — the admin's choice always wins, as on
 * native, so a white wordmark uploaded there reads on the photo too.
 */
const WORDMARK_URL = '/duncit-wordmark.png';
const WORDMARK_HEIGHT = 34;
/** The art's aspect ratio (982 × 267). */
const WORDMARK_WIDTH = Math.round((WORDMARK_HEIGHT * 982) / 267);

function scrollToTop() {
  const el = document.getElementById('main-scroll');
  (el ?? globalThis).scrollTo({ top: 0, left: 0, behavior: 'smooth' });
}

/**
 * Home's brand block (the design standard's header): the wordmark, with the
 * admin tagline under it. Tapping it goes home and refreshes the feed. Native
 * twin: components/AppHeader/HeaderBrand.
 */
export default function HeaderBrand({ logoUrl, appName, tagline }: Readonly<HeaderBrandProps>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const name = appName?.trim() || t('mweb.appHeader.brandFallback');
  const logo = logoUrl?.trim();
  const line = tagline?.trim();

  const goHome = () => {
    const alreadyHome = globalThis.window.location.pathname === '/';
    navigate('/');
    scrollToTop();
    if (alreadyHome) globalThis.dispatchEvent(new Event(HOME_REFRESH_EVENT));
  };

  const mask = `url(${WORDMARK_URL})`;
  return (
    <Stack
      data-testid="header-brand"
      onClick={goHome}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          goHome();
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={t('mweb.appHeader.goToHomeAndRefresh')}
      sx={{ cursor: 'pointer', minWidth: 0, gap: 0.75, alignItems: 'flex-start' }}
    >
      {logo ? (
        <Box
          component="img"
          src={logo}
          alt={name}
          data-testid="header-brand-logo"
          sx={{ height: WORDMARK_HEIGHT, maxWidth: WORDMARK_WIDTH, objectFit: 'contain', objectPosition: 'left center' }}
        />
      ) : (
      <Box
        role="img"
        aria-label={name}
        data-testid="header-brand-wordmark"
        sx={{
          width: WORDMARK_WIDTH,
          height: WORDMARK_HEIGHT,
          flex: '0 0 auto',
          bgcolor: 'text.primary',
          maskImage: mask,
          WebkitMaskImage: mask,
          maskSize: 'contain',
          WebkitMaskSize: 'contain',
          maskRepeat: 'no-repeat',
          WebkitMaskRepeat: 'no-repeat',
          maskPosition: 'left center',
          WebkitMaskPosition: 'left center',
        }}
      />
      )}
      {line && (
        <Typography data-testid="header-brand-tagline" noWrap sx={{ fontSize: 14, fontWeight: 500, color: 'text.secondary', maxWidth: '100%' }}>
          {line}
        </Typography>
      )}
    </Stack>
  );
}
