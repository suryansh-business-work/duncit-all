import { useNavigate } from 'react-router';
import { ButtonBase, Typography } from '@mui/material';
import { HOME_REFRESH_EVENT } from './queries';

interface HeaderBrandProps {
  /** Branding › Home header tagline; nothing shows without one. */
  tagline?: string | null;
}

function scrollToTop() {
  const el = document.getElementById('main-scroll');
  (el ?? globalThis).scrollTo({ top: 0, left: 0, behavior: 'smooth' });
}

/**
 * Home's headline (the design standard's header): the admin tagline, large,
 * with no logo over it; the words themselves name it for a screen reader.
 * Tapping it goes home and refreshes the feed. Native
 * twin: the tagline in components/AppHeader/HomeHero.
 */
export default function HeaderBrand({ tagline }: Readonly<HeaderBrandProps>) {
  const navigate = useNavigate();
  const line = tagline?.trim();
  if (!line) return null;

  const goHome = () => {
    const alreadyHome = globalThis.window.location.pathname === '/';
    navigate('/');
    scrollToTop();
    if (alreadyHome) globalThis.dispatchEvent(new Event(HOME_REFRESH_EVENT));
  };

  return (
    <Typography
      component="h1"
      sx={{ typography: 'h5', fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.15, color: 'text.primary', minWidth: 0 }}
    >
      <ButtonBase
        data-testid="header-brand-tagline"
        onClick={goHome}
        sx={{ font: 'inherit', color: 'inherit', textAlign: 'left', overflowWrap: 'anywhere', borderRadius: 1 }}
      >
        {line}
      </ButtonBase>
    </Typography>
  );
}
