import { appPageDefaults, appPageMessages, captionCueMessages, makeAppPageSchema, makeCaptionCuesSchema, type AppPageValues } from '@duncit/forms/schemas';
import type { z } from 'zod';
import { defineDemo } from '../../types';

const t = (key: string) => key;

const verdict = (result: z.ZodSafeParseResult<unknown>) =>
  result.success ? result.data : result.error.issues.map((issue) => `${issue.path.map(String).join('.')} — ${issue.message}`);

/** Website portal → Apps → an app → Details: the page shown on duncit.com/apps/<id>. */
export const appPageDemo = defineDemo<AppPageValues>({
  id: 'app-page',
  title: "An app's page on duncit.com/apps — tagline, highlights, screenshots and the promo video",
  note:
    'Change a screenshot to http:// and it is refused; promo_video_url may stay empty. Add a seventh highlight or set promo_duration_sec above 900 and the form names the limit.',
  mock: {
    ...appPageDefaults,
    tagline: 'Run your venue from your phone',
    highlights: ['Bookings in one place', 'Payouts every week'],
    screenshots: ['https://images.pexels.com/photos/1/venue.jpg'],
    promo_video_url: 'https://cdn.duncit.com/apps/venue/promo.mp4',
    promo_duration_sec: 75,
  },
  compute: (mock) => ({ Verdict: verdict(makeAppPageSchema(appPageMessages(t)).safeParse(mock)) }),
});

interface CaptionCuesMock {
  cues: { start_ms: number; end_ms: number; text: string }[];
}

/** Website portal → Apps → captions editor: one EN or HI track. */
export const captionCuesDemo = defineDemo<CaptionCuesMock>({
  id: 'video-captions',
  title: 'A caption track — whole milliseconds, in order, never two lines at once',
  note: 'Set the second cue to start at 1500 and it overlaps the first; swap the two and they are out of order. An end not after its start is refused.',
  mock: {
    cues: [
      { start_ms: 0, end_ms: 2000, text: 'Welcome to Duncit' },
      { start_ms: 2000, end_ms: 4500, text: 'Pick a pod near you' },
    ],
  },
  compute: ({ cues }) => ({ Verdict: verdict(makeCaptionCuesSchema(captionCueMessages(t)).safeParse(cues)) }),
});
