import { useMemo } from 'react';
import { Alert } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import CardGridSkeleton from '../../components/CardGridSkeleton';
import { isDone } from '../../lib/learning';
import type { LearningLanguage } from '../../lib/types';
import CardsState from './CardsState';
import PlaylistGrid from './PlaylistGrid';
import { useLearningCards } from './useLearningCards';

export interface PlaylistVideosProps {
  portal: string;
  language: LearningLanguage;
  slug: string;
  label: string;
  /** How many videos the header says it has, so the placeholders match. */
  total: number;
  /** Leave out the finished ones. */
  incompleteOnly?: boolean;
  editable?: boolean;
}

/** One playlist's videos, loaded when it is shown. */
export default function PlaylistVideos({ portal, language, slug, label, total, incompleteOnly = false, editable = false }: Readonly<PlaylistVideosProps>) {
  const { t } = useTranslation();
  const pages = useLearningCards({ portal, language, playlistSlug: slug });
  const cards = useMemo(() => (incompleteOnly ? pages.rows.filter((card) => !isDone(card)) : pages.rows), [incompleteOnly, pages.rows]);
  return (
    <CardsState
      pages={pages}
      empty={t('learning.playlist.missing')}
      placeholder={<CardGridSkeleton label={t('learning.portal.loading')} count={Math.min(Math.max(total, 1), 8)} />}
    >
      {cards.length === 0 ? (
        <Alert severity="success">{t('learning.playlist.complete')}</Alert>
      ) : (
        <PlaylistGrid portal={portal} slug={slug} cards={cards} label={label} editable={editable} />
      )}
    </CardsState>
  );
}
