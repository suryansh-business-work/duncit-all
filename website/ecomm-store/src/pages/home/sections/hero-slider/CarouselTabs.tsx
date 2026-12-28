import { Box } from '@mui/material';
import { keyframes } from '@mui/material/styles';

import type { StoreSectionItem } from '../../../../graphql/catalog';
import { useStoreT } from '../../../../i18n';
import { STORE_TOKENS as T } from '../../../../theme/tokens';
import { SLIDE_MS } from './useCarousel';

interface CarouselTabsProps {
  slides: readonly StoreSectionItem[];
  index: number;
  /** The slides are moving on by themselves: the current line fills until they do. */
  playing: boolean;
  goTo: (index: number) => void;
}

const fill = keyframes({ from: { transform: 'scaleX(0)' }, to: { transform: 'scaleX(1)' } });

/** One named tab per slide, so a shopper sees what else is there before opening it; the current one says so (aria-current). */
export function CarouselTabs({ slides, index, playing, goTo }: Readonly<CarouselTabsProps>) {
  const { t } = useStoreT();
  return (
    <Box sx={{ flexGrow: 1, minWidth: 0, display: 'grid', gridAutoFlow: 'column', gridAutoColumns: 'minmax(0, 1fr)', columnGap: { xs: '10px', md: '20px' } }}>
      {slides.map((item, position) => {
        const label = item.eyebrow || item.title;
        const current = position === index;
        const goLabel = t('ecommStore.hero.goTo', { vars: { n: position + 1 } });
        return (
          <Box
            key={item.id}
            component="button"
            type="button"
            aria-label={label ? `${label}. ${goLabel}` : goLabel}
            aria-current={current ? 'true' : undefined}
            onClick={() => goTo(position)}
            sx={{ border: 0, p: 0, minWidth: 0, minHeight: 48, bgcolor: 'transparent', cursor: 'pointer', font: 'inherit', textAlign: 'left', color: current ? T.ink : T.muted, '&:hover': { color: T.ink } }}
          >
            <Box component="span" sx={{ display: 'block', height: 3, borderRadius: T.radius.pill, bgcolor: T.inputBorder, overflow: 'hidden' }}>
              {current ? (
                <Box component="span" data-testid="hero-progress" sx={{ display: 'block', height: '100%', bgcolor: T.ink, transformOrigin: 'left', ...(playing ? { animation: `${fill} ${SLIDE_MS}ms linear` } : {}) }} />
              ) : null}
            </Box>
            <Box component="span" sx={{ display: 'block', mt: '10px', fontWeight: 600, fontSize: { xs: '0.9375rem', md: '1.0625rem' }, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {label}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}
