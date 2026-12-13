import { useCallback, useRef, useState } from 'react';
import { Box, Stack } from '@mui/material';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import { DuncitRoundButton } from '@duncit/buttons';
import { isReelPreloaded, shouldExtendReelFeed, type TutorialOptionFlags } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import LearningReelCard, { type LearningCardHandlers } from './LearningReelCard';
import type { LearningCard } from './queries';
import { useLearningPlayerPrefs } from './useLearningPlayerPrefs';

interface Props extends LearningCardHandlers {
  cards: LearningCard[];
  topicLabels: ReadonlyMap<string, string>;
  options: TutorialOptionFlags;
  onNearEnd: () => void;
}

/** One video per screen: the browser's own scrolling, snapped — so a swipe, a wheel and the keyboard all work. */
const FEED_SX = {
  height: '100%',
  overflowY: 'auto',
  overscrollBehaviorY: 'contain',
  scrollSnapType: 'y mandatory',
  scrollbarWidth: 'none',
  '&::-webkit-scrollbar': { display: 'none' },
} as const;

const STEP_SX = { width: 40, height: 40, minWidth: 40, minHeight: 40, bgcolor: 'background.paper', color: 'text.primary' } as const;

/** The vertical Learnings reel: only the video on screen plays, its neighbours buffer. Native twin: TutorialFeed. */
export default function LearningReels({ cards, topicLabels, options, onNearEnd, ...handlers }: Readonly<Props>) {
  const { t } = useTranslation();
  const feed = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [soundOn, setSoundOn] = useState(false);
  const toggleSound = useCallback(() => setSoundOn((on) => !on), []);
  const soundBlocked = useCallback(() => setSoundOn(false), []);
  const prefs = useLearningPlayerPrefs();

  const onScroll = () => {
    const node = feed.current;
    if (!node || node.clientHeight === 0) return;
    const index = Math.min(cards.length - 1, Math.max(0, Math.round(node.scrollTop / node.clientHeight)));
    if (index === activeIndex) return;
    setActiveIndex(index);
    if (shouldExtendReelFeed(index, cards.length)) onNearEnd();
  };

  const goTo = (index: number) => {
    const node = feed.current;
    node?.scrollTo({ top: index * node.clientHeight, behavior: 'smooth' });
  };

  return (
    <>
      <Box ref={feed} onScroll={onScroll} sx={FEED_SX} data-testid="learnings-feed">
        {cards.map((card, index) => (
          <Box key={card.id} sx={{ height: '100%', scrollSnapAlign: 'start', scrollSnapStop: 'always' }}>
            <LearningReelCard
              card={card}
              topicLabel={topicLabels.get(card.topic) ?? ''}
              options={options}
              active={index === activeIndex}
              preload={isReelPreloaded(index, activeIndex)}
              soundOn={soundOn}
              prefs={prefs}
              onToggleSound={toggleSound}
              onSoundBlocked={soundBlocked}
              {...handlers}
            />
          </Box>
        ))}
      </Box>
      {cards.length > 1 && (
        <Stack spacing={1} sx={{ position: 'absolute', right: 16, top: '50%', transform: 'translateY(-50%)', display: { xs: 'none', md: 'flex' } }}>
          <DuncitRoundButton data-testid="learnings-previous" aria-label={t('mweb.tutorials.previousVideo')} disabled={activeIndex === 0} onClick={() => goTo(activeIndex - 1)} sx={STEP_SX}>
            <KeyboardArrowUpIcon />
          </DuncitRoundButton>
          <DuncitRoundButton data-testid="learnings-next" aria-label={t('mweb.tutorials.nextVideo')} disabled={activeIndex >= cards.length - 1} onClick={() => goTo(activeIndex + 1)} sx={STEP_SX}>
            <KeyboardArrowDownIcon />
          </DuncitRoundButton>
        </Stack>
      )}
    </>
  );
}
