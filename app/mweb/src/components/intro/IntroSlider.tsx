import { useMemo, useRef, useState, type UIEvent } from 'react';
import { Box, useMediaQuery } from '@mui/material';
import { ThemeProvider } from '@mui/material/styles';
import { auth } from '@duncit/auth-tokens';
import { useThemeTokens } from '../../hooks/useThemeTokens';
import { useTranslation } from '../../i18n/useTranslation';
import { buildTheme } from '../../theme';
import AuthWordmark from '../AuthWordmark';
import IntroArtwork from './IntroArtwork';
import IntroCard from './IntroCard';
import { useIntroSlides } from './useIntroSlides';
import { AIRY } from '../ui-standard/layout';

const SLIDES = [
  { id: 'find', title: 'mweb.intro.findTitle', body: 'mweb.intro.findBody' },
  { id: 'meet', title: 'mweb.intro.meetTitle', body: 'mweb.intro.meetBody' },
  { id: 'ticket', title: 'mweb.intro.ticketTitle', body: 'mweb.intro.ticketBody' },
] as const;

const { scrim } = auth.hero;

interface Props {
  onStart: () => void;
  onLogin: () => void;
}

/**
 * The first-visit slider, before sign-in: three things the app does, swiped by
 * hand (nothing advances on its own), over Admin's pictures. Native twin:
 * screens/IntroScreen.
 */
export default function IntroSlider({ onStart, onLogin }: Readonly<Props>) {
  const { t } = useTranslation();
  const pictures = useIntroSlides();
  const palettes = useThemeTokens();
  const dark = useMemo(() => buildTheme('dark', palettes.dark), [palettes]);
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const pager = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const slide = SLIDES[index];

  const select = (page: number) => {
    setIndex(page);
    const el = pager.current;
    el?.scrollTo?.({ left: page * el.clientWidth, behavior: reduceMotion ? 'auto' : 'smooth' });
  };

  /** Follows a swipe; an overscroll past either end is no page. */
  const onScroll = (event: UIEvent<HTMLDivElement>) => {
    const { scrollLeft, clientWidth } = event.currentTarget;
    const page = Math.round(scrollLeft / (clientWidth || 1));
    if (SLIDES[page]) setIndex(page);
  };

  return (
    <ThemeProvider theme={dark}>
      <Box data-testid="intro-screen" sx={{ position: 'fixed', inset: 0, display: 'flex', justifyContent: 'center', overflowY: 'auto', bgcolor: 'background.default', color: 'text.primary' }}>
        {pictures.length > 0 && (
          <Box
            component="img"
            data-testid="intro-backdrop"
            src={pictures[index % pictures.length]}
            alt=""
            sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(24px)' }}
          />
        )}
        <Box aria-hidden sx={{ position: 'absolute', inset: 0, backgroundImage: `linear-gradient(180deg, ${scrim.clear} 0%, ${scrim.ground} 100%)` }} />
        <Box sx={{ position: 'relative', width: '100%', maxWidth: 420, display: 'flex', flexDirection: 'column', minHeight: '100%' }}>
          <Box sx={{ px: AIRY.gutter, pt: 2 }}>
            <AuthWordmark size={32} />
          </Box>
          <Box
            ref={pager}
            data-testid="intro-pager"
            role="group"
            aria-label={t('mweb.intro.slideOf', { vars: { current: index + 1, total: SLIDES.length } })}
            onScroll={onScroll}
            sx={{ flex: 1, minHeight: 0, display: 'flex', overflowX: 'auto', scrollSnapType: 'x mandatory', scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' } }}
          >
            {SLIDES.map(({ id }) => (
              <IntroArtwork key={id} slide={id} pictures={pictures} />
            ))}
          </Box>
          <IntroCard title={t(slide.title)} body={t(slide.body)} index={index} count={SLIDES.length} onSelect={select} onStart={onStart} onLogin={onLogin} />
        </Box>
      </Box>
    </ThemeProvider>
  );
}
