import { TUTORIAL_STUDIO_APPS } from '@duncit/tutorial-form';
import { answerQuery } from '../hooks-mock';
import type { AppPageRow, AppTutorialRow, CaptionTrack } from '../../src/pages/website/apps/queries';

/** One app's page as `appPages` returns it; a page never saved has no `updated_at`. */
export const makeAppPage = (over: Partial<AppPageRow> = {}): AppPageRow & { __typename: 'AppPage' } => ({
  __typename: 'AppPage',
  app_id: 'venue',
  tagline: 'Run your venue',
  about: 'Bookings, payouts and guests in one place.',
  highlights: ['Bookings'],
  screenshots: [],
  promo_video_url: '',
  promo_thumbnail_url: '',
  promo_duration_sec: 0,
  promo_language: 'en',
  is_published: false,
  updated_at: null,
  ...over,
});

/** A Learning listed under the venue app's page. */
export const makeAppTutorial = (over: Partial<AppTutorialRow> = {}): AppTutorialRow & { __typename: 'Tutorial' } => ({
  __typename: 'Tutorial',
  id: 't1',
  title: 'Add your first space',
  description: 'Rooms, tables and slots',
  topic: 'joining',
  language: 'en',
  video_url: 'https://ik.imagekit.io/duncit/space.mp4',
  audio_versions: [],
  thumbnail_url: '',
  duration_sec: 95,
  status: 'DRAFT',
  sort_order: 1,
  apps: ['venue'],
  view_count: 12,
  ...over,
});

/** A subtitle track; English, ready and made from the video unless told otherwise. */
export const makeCaptionTrack = (over: Partial<CaptionTrack> = {}): CaptionTrack & { __typename: 'VideoCaptionTrack' } => ({
  __typename: 'VideoCaptionTrack',
  language: 'en',
  status: 'READY',
  source: 'AUTO',
  error: null,
  updated_at: '2026-12-01T10:00:00.000Z',
  cues: [
    { start_ms: 0, end_ms: 1500, text: 'Welcome to Duncit Venue' },
    { start_ms: 1500, end_ms: 3000, text: 'Add your first space' },
  ],
  ...over,
});

/** The studio apps by name, as the Learning editor's app list reads them. */
export const answerStudioApps = () =>
  answerQuery(TUTORIAL_STUDIO_APPS, {
    data: {
      studioApps: [
        { __typename: 'StudioApp', app: 'VENUE', studio: 'venue', name: 'Duncit Venue' },
        { __typename: 'StudioApp', app: 'HOST', studio: 'host', name: 'Duncit Host' },
      ],
    },
  });
