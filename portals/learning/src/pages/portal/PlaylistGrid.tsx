import { Box } from '@mui/material';
import VideoCard from '../../components/VideoCard';
import { CARD_GRID_SX } from '../../components/cardGrid';
import { absoluteUrl, cardPercent, isDone, isStarted, UNFILED_SLUG, watchPath } from '../../lib/learning';
import type { LearningCard } from '../../lib/types';

export interface PlaylistGridProps {
  portal: string;
  /** The playlist's slug, carried to the watch page ('' or "unfiled" for none). */
  slug: string;
  cards: readonly LearningCard[];
  /** The list's accessible name: the playlist's. */
  label: string;
  /** Managers get Edit on each card. */
  editable?: boolean;
}

/** The videos of one playlist as cards. */
export default function PlaylistGrid({ portal, slug, cards, label, editable = false }: Readonly<PlaylistGridProps>) {
  const list = slug === '' || slug === UNFILED_SLUG ? null : slug;
  return (
    <Box component="ul" sx={CARD_GRID_SX} aria-label={label}>
      {cards.map((card) => (
        <Box component="li" key={card.id}>
          <VideoCard
            id={card.id}
            title={card.title}
            thumbnailUrl={card.thumbnail_url}
            durationSec={card.duration_sec}
            percent={cardPercent(card)}
            done={isDone(card)}
            started={isStarted(card)}
            to={watchPath(card.id, { list, portal })}
            url={absoluteUrl(watchPath(card.id))}
            counts={{ views: card.view_count, likes: card.like_count, comments: card.comment_count }}
            onlyLanguage={card.only_language}
            editable={editable}
          />
        </Box>
      ))}
    </Box>
  );
}
