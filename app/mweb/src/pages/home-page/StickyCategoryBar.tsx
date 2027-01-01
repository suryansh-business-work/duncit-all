import { useEffect, useState, type RefObject } from 'react';
import { Box, Portal } from '@mui/material';
import { APP_SHELL_MAX_WIDTH } from '../../app/appLayout';
import { AIRY } from '../../components/ui-standard';
import type { CategoryDarkIcons } from '../../hooks/useCategoryDarkIcons';
import { useTranslation } from '../../i18n/useTranslation';
import HomeRail from './HomeRail';
import { VibeChip, type VibeCategory } from './HomeVibeChips';

interface Props {
  /** The category tiles; the bar takes over once they have scrolled away. */
  anchor: RefObject<HTMLElement | null>;
  categories: VibeCategory[];
  selectedId: string;
  onSelect: (id: string) => void;
  allIcon?: string | null;
  darkIcons: CategoryDarkIcons;
}

/** Where the bar sits, or null while the tiles are still on screen. */
function usePinnedTop(anchor: Props['anchor']) {
  const [top, setTop] = useState<number | null>(null);
  useEffect(() => {
    const scroller = document.getElementById('main-scroll');
    if (!scroller) return undefined;
    const follow = () => {
      const edge = scroller.getBoundingClientRect().top;
      const tiles = anchor.current?.getBoundingClientRect();
      setTop(tiles && tiles.bottom <= edge ? edge : null);
    };
    scroller.addEventListener('scroll', follow, { passive: true });
    return () => scroller.removeEventListener('scroll', follow);
  }, [anchor]);
  return top;
}

/** The categories as compact chips, fixed at the top of Home while it is
 * scrolled past their tiles. Native twin: home/StickyCategoryBar. */
export default function StickyCategoryBar({ anchor, categories, selectedId, onSelect, allIcon, darkIcons }: Readonly<Props>) {
  const { t } = useTranslation();
  const top = usePinnedTop(anchor);
  if (top === null || categories.length === 0) return null;

  return (
    <Portal>
      <Box
        data-testid="home-sticky-categories"
        sx={{
          position: 'fixed',
          top,
          left: 0,
          right: 0,
          maxWidth: APP_SHELL_MAX_WIDTH,
          mx: 'auto',
          px: AIRY.gutter,
          py: 1,
          zIndex: (theme) => theme.zIndex.appBar - 1,
          bgcolor: 'background.default',
          borderBottom: '1px solid var(--duncit-card-border)',
        }}
      >
        <HomeRail gap={1} arrows={false}>
          <VibeChip
            testId="sticky-chip-all"
            label={t('mweb.home.vibeAll')}
            icon={darkIcons.all(selectedId === '') ?? allIcon}
            selected={selectedId === ''}
            onClick={() => onSelect('')}
          />
          {categories.map((category) => {
            const selected = category.id === selectedId || category.subs.some((s) => s.id === selectedId);
            return (
              <VibeChip
                key={category.id}
                testId={`sticky-chip-${category.id}`}
                label={category.name}
                icon={darkIcons.of(category.id, selected) ?? category.icon}
                selected={selected}
                onClick={() => onSelect(category.id === selectedId ? '' : category.id)}
              />
            );
          })}
        </HomeRail>
      </Box>
    </Portal>
  );
}
