import { render } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { ConfirmProvider } from '@duncit/dialogs';
import { DEFAULT_TUTORIAL_OPTIONS, type TutorialOptionFlags } from '@duncit/utils';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import LearningsPage from '..';
import { LEARNINGS_FEED, LEARNING_CAPTIONS, LEARNING_OPTIONS, LEARNING_TOPICS, type LearningCard, type LearningCaptionsData } from '../queries';

/** A feed row as the server sends it — typename included, so the mock cache behaves like the real one. */
export const card = (over: Partial<LearningCard> = {}): LearningCard & { __typename: 'Tutorial' } => ({
  __typename: 'Tutorial',
  id: 't1',
  title: 'Join a pod',
  description: 'Open a pod and tap Join.',
  topic: 'joining',
  language: 'en',
  video_url: 'https://ik.imagekit.io/duncit/a.mp4',
  audio_versions: [],
  thumbnail_url: 'https://ik.imagekit.io/duncit/a.jpg',
  duration_sec: 125,
  like_count: 4,
  comment_count: 2,
  view_count: 30,
  share_count: 1,
  save_count: 6,
  helpful_count: 7,
  not_helpful_count: 1,
  liked_by_me: false,
  watched_by_me: false,
  saved_by_me: false,
  helpful_by_me: null,
  ...over,
});

/** Answers every feed request, and remembers what each one asked for. */
export const feedMock = (rows: LearningCard[], asked: Record<string, unknown>[] = [], hasMore = false): MockedResponse => ({
  request: {
    query: LEARNINGS_FEED,
    variables: (variables) => {
      asked.push(variables as Record<string, unknown>);
      return true;
    },
  },
  result: { data: { tutorials: { __typename: 'TutorialPage', total: rows.length, page: 1, has_more: hasMore, rows } } },
  maxUsageCount: 30,
});

export const feedErrorMock = (): MockedResponse => ({
  request: { query: LEARNINGS_FEED, variables: () => true },
  error: new Error('down'),
});

export const topicsMock = (keys: string[] = ['joining']): MockedResponse => ({
  request: { query: LEARNING_TOPICS },
  result: {
    data: {
      tutorialTopics: keys.map((key) => ({ __typename: 'TutorialTopic', id: key, key, label: key === 'joining' ? 'Joining pods' : key })),
    },
  },
  maxUsageCount: 5,
});

export const optionsMock = (over: Partial<TutorialOptionFlags> = {}): MockedResponse => ({
  request: { query: LEARNING_OPTIONS },
  result: { data: { tutorialOptions: { __typename: 'TutorialOptions', ...DEFAULT_TUTORIAL_OPTIONS, ...over } } },
  maxUsageCount: 5,
});

/** Answers every subtitles request with these tracks (none by default), and remembers which video asked. */
export const captionsMock = (tracks: LearningCaptionsData['videoCaptions'] = [], asked: string[] = []): MockedResponse => ({
  request: {
    query: LEARNING_CAPTIONS,
    variables: (variables) => {
      asked.push(String(variables.owner_id));
      return true;
    },
  },
  result: { data: { videoCaptions: tracks.map((track) => ({ __typename: 'VideoCaptionTrack', ...track, cues: track.cues.map((cue) => ({ __typename: 'VideoCaptionCue', ...cue })) })) } },
  maxUsageCount: 30,
});

const Where = () => {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{pathname + search}</p>;
};

export function renderLearnings(mocks: MockedResponse[], entry = '/learnings') {
  return render(
    <MockedProvider mocks={mocks} mockLinkDefaultOptions={{ delay: 0 }}>
      <ConfirmProvider>
        <MemoryRouter initialEntries={['/menu', entry]} initialIndex={1}>
          <Where />
          <Routes>
            <Route path="/learnings" element={<LearningsPage />} />
            <Route path="/menu" element={<p>the menu</p>} />
          </Routes>
        </MemoryRouter>
      </ConfirmProvider>
    </MockedProvider>,
  );
}

export const page = (rows: LearningCard[] = [card()], options: Partial<TutorialOptionFlags> = {}) => [
  feedMock(rows),
  topicsMock(),
  optionsMock(options),
  captionsMock(),
];
