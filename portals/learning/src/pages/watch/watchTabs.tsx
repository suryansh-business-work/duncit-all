import type { ReactNode } from 'react';
import { LearningAskAi, LearningComments, type Translate } from '@duncit/shell';
import type { LearningLanguage } from '../../lib/types';

/** One tab under the player: the shared watch view draws the strip and keeps the open tab in the URL. */
export interface WatchTabSpec {
  key: string;
  label: string;
  content: ReactNode;
}

export interface WatchTabsInput {
  t: Translate;
  /** Phones and tablets: the playlist has no column beside the player, so it is a tab. */
  compact: boolean;
  /** The playlist, drawn for a tab. */
  playlist: ReactNode;
  tutorialId: string;
  portal: string;
  language: LearningLanguage;
  canModerate: boolean;
  /** The video's comment count as the page loaded it (the same number as the engagement bar's). */
  commentCount: number;
  /** A comment to scroll to and mark (`?c=`): the tabs open on the comments. */
  highlightCommentId?: string;
  /** A source chip in an answer was clicked: open that video at that second. */
  onOpenSource: (source: { tutorial_id: string; start_sec?: number | null }) => void;
}

/**
 * The tabs the page adds under the player: Comments and Ask AI, and on phones
 * and tablets the Playlist too (first, unless a link points at a comment).
 * The transcript and the chapters are the player's own panels.
 */
export function watchTabs({ t, compact, playlist, tutorialId, portal, language, canModerate, commentCount, highlightCommentId, onOpenSource }: Readonly<WatchTabsInput>): WatchTabSpec[] {
  const tabs: WatchTabSpec[] = [
    {
      key: 'comments',
      label: t('learning.watch.tabComments'),
      content: <LearningComments tutorialId={tutorialId} canModerate={canModerate} commentCount={commentCount} highlightCommentId={highlightCommentId} />,
    },
    {
      key: 'ask',
      label: t('learning.watch.tabAsk'),
      content: <LearningAskAi portal={portal} tutorialId={tutorialId} language={language} onOpenSource={onOpenSource} />,
    },
  ];
  if (!compact) return tabs;
  const playlistTab = { key: 'playlist', label: t('learning.watch.tabPlaylist'), content: playlist };
  return highlightCommentId ? [...tabs, playlistTab] : [playlistTab, ...tabs];
}
