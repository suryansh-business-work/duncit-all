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
 * Home's line under the header row: the admin tagline, quiet, with no logo; the words themselves name it for a screen reader.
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
      sx={{ fontSize: 14, fontWeight: 400, lineHeight: '20px', color: 'text.secondary', minWidth: 0 }}
    >
      <ButtonBase
        data-testid="header-brand-tagline"
        onClick={goHome}
        // 20px of layout, as native's line: the 24px hit area (the AA minimum) spills 2px each side,
        // and the coarse-pointer 44px rule is kept off it.
        sx={{ display: 'flex', minHeight: 24, my: '-2px', font: 'inherit', color: 'inherit', textAlign: 'left', overflowWrap: 'anywhere', borderRadius: 1 }}
      >
        {line}
      </ButtonBase>
    </Typography>
  );
}
