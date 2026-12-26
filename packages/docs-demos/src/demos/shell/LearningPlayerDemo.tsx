import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter } from 'react-router';
import type { MockedResponse } from '@apollo/client/testing';
import {
  DOWNLOAD_LEARNING,
  fallbackT,
  LEARNING_CAPTIONS,
  LearningWatch,
  MARK_LEARNING_WATCHED,
  RECORD_LEARNING_PLAY,
  RECORD_LEARNING_SHARE,
  REPORT_LEARNING_HEARTBEAT,
  type LearningCounts,
  type LearningVideo,
} from '@duncit/shell';
import { defineDemo } from '../../types';

export interface LearningPlayerMock {
  rows: LearningVideo[];
  /** One subtitle line shown over every video from 1 s to 6 s. */
  captionLine: string;
  hasMore: boolean;
  /** The numbers drawn under the title (a console reads them from its own queries). */
  stats: LearningCounts;
  /** The text of the extra "Notes" tab a page can add under the player. */
  notes: string;
}

const SAMPLE_VIDEO = 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4';
const SAMPLE_POSTER = 'https://images.pexels.com/photos/5905709/pexels-photo-5905709.jpeg';

export const LEARNING_PLAYER_MOCK: LearningPlayerMock = {
  captionLine: 'Open the lead, then press Call.',
  hasMore: false,
  stats: { views: 1280, likes: 96, comments: 14 },
  notes: 'A page adds its own tabs (comments, Ask AI, notes) under the player with extraTabs.',
  rows: [
    {
      id: '6763a1f0c2b4e91d3a5f0a11',
      title: 'Calling a lead from the CRM',
      description: 'Find the lead, place the call and log what was said.',
      language: 'en',
      video_url: SAMPLE_VIDEO,
      thumbnail_url: SAMPLE_POSTER,
      duration_sec: 5,
      watched_by_me: true,
      audio_versions: [{ language: 'hi', video_url: SAMPLE_VIDEO }],
      chapters: [
        { start_sec: 0, title: 'Find the lead' },
        { start_sec: 2, title: 'Place the call' },
        { start_sec: 4, title: 'Log the call' },
      ],
      renditions: [{ label: '480p', height: 480, url: SAMPLE_VIDEO, size_bytes: 1_048_576 }],
      language_versions: [
        {
          id: '6763a1f0c2b4e91d3a5f0a21',
          language: 'hi',
          title: 'CRM se lead ko call karna',
          description: 'Lead dhundho, call lagao aur jo baat hui use log karo.',
          video_url: SAMPLE_VIDEO,
          thumbnail_url: SAMPLE_POSTER,
          duration_sec: 5,
          chapters: [
            { start_sec: 0, title: 'Lead dhundho' },
            { start_sec: 3, title: 'Call lagao' },
          ],
          renditions: [],
        },
      ],
      my_progress: { position_sec: 2, watched_pct: 40, completed: false, watch_seconds: 2 },
    },
    {
      id: '6763a1f0c2b4e91d3a5f0a12',
      title: 'Moving a lead to the next stage',
      description: 'Stages only move forward; the reason is kept in the log.',
      language: 'en',
      video_url: SAMPLE_VIDEO,
      thumbnail_url: SAMPLE_POSTER,
      duration_sec: 5,
      watched_by_me: false,
      audio_versions: [],
      chapters: [],
    },
    {
      id: '6763a1f0c2b4e91d3a5f0a13',
      title: 'Lead Quality Score, read in a minute',
      description: 'What 60+ means and where the evidence comes from.',
      language: 'en',
      video_url: SAMPLE_VIDEO,
      thumbnail_url: SAMPLE_POSTER,
      duration_sec: 5,
      watched_by_me: false,
      audio_versions: [],
      chapters: [{ start_sec: 0, title: 'The score' }],
    },
  ],
};

const mocksFor = (mock: LearningPlayerMock): MockedResponse[] => [
  {
    request: { query: LEARNING_CAPTIONS, variables: () => true },
    result: {
      data: {
        videoCaptions: [
          {
            __typename: 'VideoCaptionTrack',
            language: 'en',
            cues: [{ __typename: 'VideoCaptionCue', start_ms: 1000, end_ms: 6000, text: mock.captionLine }],
          },
        ],
      },
    },
    maxUsageCount: Number.POSITIVE_INFINITY,
  },
  {
    request: { query: RECORD_LEARNING_PLAY, variables: () => true },
    result: { data: { recordTutorialPlay: { __typename: 'TutorialActivityResult', tutorial_id: 'demo' } } },
    maxUsageCount: Number.POSITIVE_INFINITY,
  },
  {
    request: { query: MARK_LEARNING_WATCHED, variables: () => true },
    result: { data: { markTutorialWatched: { __typename: 'TutorialWatchResult', tutorial_id: 'demo', watched: true } } },
    maxUsageCount: Number.POSITIVE_INFINITY,
  },
  {
    request: { query: REPORT_LEARNING_HEARTBEAT, variables: () => true },
    result: { data: { reportLearningHeartbeat: { __typename: 'LearningHeartbeatResult', completed: false, watched_pct: 40, position_sec: 2 } } },
    maxUsageCount: Number.POSITIVE_INFINITY,
  },
  {
    request: { query: RECORD_LEARNING_SHARE, variables: () => true },
    result: { data: { recordTutorialShare: { __typename: 'TutorialActivityResult', tutorial_id: 'demo' } } },
    maxUsageCount: Number.POSITIVE_INFINITY,
  },
  {
    request: { query: DOWNLOAD_LEARNING, variables: () => true },
    result: { data: { downloadTutorial: { __typename: 'TutorialDownload', tutorial_id: 'demo', url: SAMPLE_VIDEO, file_name: 'demo.mp4' } } },
    maxUsageCount: Number.POSITIVE_INFINITY,
  },
];

const noop = () => undefined;

export const learningPlayerDemo = defineDemo<LearningPlayerMock>({
  id: 'learning-player',
  title: 'The Learning player: subtitles, speed, EN / HI audio, chapters and a playlist',
  note:
    'LearningWatch over three sample CRM training videos, as the Learning console and the Partners app draw it. Click the picture to play or pause, double-click for full screen, press ? for every shortcut, open the gear for speed, sound, picture, subtitles, quality and the EN / HI switch (the first video has both, and carries on from the same moment; a page puts its own title and description in that language with rowInLanguage). Click a chapter to jump to it; play one to the end to see it marked watched. Set hasMore to true to see "Show more", change stats to move the counts, or give a row an empty chapters list to hide its chapters.',
  mock: LEARNING_PLAYER_MOCK,
  render: (mock) => (
    <MockedProvider mocks={mocksFor(mock)}>
      <MemoryRouter>
        <LearningWatch
          key={mock.rows.map((row) => row.id).join()}
          list={{ rows: mock.rows, loading: false, retry: noop, hasMore: mock.hasMore, loadingMore: false, loadMore: noop }}
          stats={mock.stats}
          extraTabs={[{ key: 'notes', label: 'Notes', content: <p>{mock.notes}</p> }]}
          copy={{
            heading: fallbackT('learning.portal.playlistLabel'),
            nowPlaying: fallbackT('learning.portal.nowPlaying'),
            showMore: fallbackT('learning.portal.showMore'),
            loading: fallbackT('learning.portal.loading'),
            empty: fallbackT('learning.portal.empty'),
            progress: ({ done, remaining }) => fallbackT('learning.portal.progress', { vars: { done, remaining } }),
            chapters: fallbackT('learning.portal.chapters'),
          }}
        />
      </MemoryRouter>
    </MockedProvider>
  ),
});
