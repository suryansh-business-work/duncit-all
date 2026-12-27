import { Box } from '@mui/material';

import type { StoreSectionItem } from '../../../../graphql/catalog';
import { useStoreT } from '../../../../i18n';
import { STORE_TOKENS as T } from '../../../../theme/tokens';

interface CarouselDotsProps {
  slides: readonly StoreSectionItem[];
  index: number;
  goTo: (index: number) => void;
}

/** One bar per slide, each a full-height button; the current one is dark and says so (aria-current). */
export function CarouselDots({ slides, index, goTo }: Readonly<CarouselDotsProps>) {
  const { t } = useStoreT();
  return (
    <>
      {slides.map((item, position) => (
        <Box
          key={item.id}
          component="button"
          type="button"
          aria-label={t('ecommStore.hero.goTo', { vars: { n: position + 1 } })}
          aria-current={position === index ? 'true' : undefined}
          onClick={() => goTo(position)}
          sx={{ border: 0, p: 0, bgcolor: 'transparent', cursor: 'pointer', width: { xs: 40, md: 56 }, height: 44, display: 'flex', alignItems: 'center' }}
        >
          <Box component="span" sx={{ display: 'block', width: '100%', height: 4, borderRadius: T.radius.pill, bgcolor: position === index ? T.ink : T.inputBorder }} />
        </Box>
      ))}
    </>
  );
}
