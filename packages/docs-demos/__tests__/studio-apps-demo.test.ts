import { describe, expect, it } from 'vitest';
import { studioAppsDemos } from '../src/demos/utils/studio-apps';

/** The "Get the <app> app" card demo the Tech portal's Package Documentation runs, with the shipped English copy. */

const [demo] = studioAppsDemos;
type Mock = typeof demo.mock;
const run = (mock: Mock) => (demo.compute as (m: Mock) => Record<string, unknown>)(mock);

describe('studio-app-card demo', () => {
  it("shows the Venue Studio card with both stores for the Venue Options screen", () => {
    expect(run(demo.mock)).toEqual({
      title: 'Get the Venue Studio app',
      line: 'Run your venue, bookings and food orders from one app.',
      buttons: [
        'Get it on Google Play → https://play.google.com/store/apps/details?id=com.duncit.venue',
        'Download on the App Store → https://apps.apple.com/in/app/venue-studio/id6740000001',
      ],
    });
  });

  it('shows the Gig Jobs card with its one store on Gig Jobs', () => {
    expect(run({ ...demo.mock, target: { studio: 'gig' } })).toEqual({
      title: 'Get the Gig Jobs app',
      line: 'Find paid gigs near you, or post one, from one app.',
      buttons: ['Get it on Google Play → https://play.google.com/store/apps/details?id=com.duncit.gigs'],
    });
  });

  it('shows no card for an app on no store yet', () => {
    expect(run({ ...demo.mock, target: { mode: 'HOST' } })).toEqual({ card: 'not shown' });
  });
});
