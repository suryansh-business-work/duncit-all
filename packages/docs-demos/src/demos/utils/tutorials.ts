import {
  DEFAULT_TUTORIAL_OPTIONS,
  formatTutorialDuration,
  hasStartedTutorial,
  hasTutorialFilters,
  hasWatchedEnough,
  parseTutorialFilters,
  tutorialFeedVariables,
  tutorialFilterParams,
  tutorialMenu,
  tutorialSheetFilterCount,
  tutorialShareUrl,
  withFocusedFirst,
} from '@duncit/utils';
import { defineDemo, type PackageDemo } from '../../types';

interface TutorialsMock {
  /** The query string a Tutorials link carried. */
  query: string;
  /** Seconds played, and the video's length. */
  position: number;
  duration: number;
  /** The ids on the page the feed returned, in server order. */
  pageIds: string[];
  /** The member's own state on the video, and whether Support allows downloads. */
  saved: boolean;
  watched: boolean;
  helpful: boolean | null;
  allowDownload: boolean;
}

export const tutorialsDemos: PackageDemo[] = [
  defineDemo<TutorialsMock>({
    id: 'tutorials',
    title: 'tutorials — the Learnings feed filters, the watched rule and the share link',
    note:
      'query is the URL both apps read the filters from: change lang to "fr" and it is ignored, add v=<id> and that tutorial moves to the front of the page. position/duration is the watched rule — it flips to true at 90% of the video, and a zero duration never counts (the player\'s ended event covers it).',
    mock: {
      query: 'q=pods&topic=joining-pods&lang=hi&v=t3',
      position: 135,
      duration: 150,
      pageIds: ['t1', 't2', 't3'],
      saved: true,
      watched: false,
      helpful: null,
      allowDownload: false,
    },
    compute: ({ query, position, duration, pageIds, saved, watched, helpful, allowDownload }) => {
      const params = new URLSearchParams(query);
      const filters = parseTutorialFilters((name) => params.get(name));
      return {
        filters,
        narrowed: hasTutorialFilters(filters),
        sheetCount: tutorialSheetFilterCount(filters),
        started: hasStartedTutorial(position),
        menu: tutorialMenu(
          {
            like_count: 0,
            comment_count: 0,
            view_count: 0,
            share_count: 0,
            save_count: 0,
            helpful_count: 0,
            not_helpful_count: 0,
            saved_by_me: saved,
            watched_by_me: watched,
            helpful_by_me: helpful,
          },
          { ...DEFAULT_TUTORIAL_OPTIONS, allow_download: allowDownload },
        ).map((item) => (item.active ? `${item.action} (on)` : item.action)),
        urlParams: tutorialFilterParams(filters),
        feedVariables: tutorialFeedVariables(filters),
        watched: hasWatchedEnough(position, duration),
        length: formatTutorialDuration(duration),
        pageOrder: withFocusedFirst(pageIds.map((id) => ({ id })), filters.focus).map((row) => row.id),
        shareUrl: tutorialShareUrl('https://app.duncit.com', 't3'),
      };
    },
  }),
];
