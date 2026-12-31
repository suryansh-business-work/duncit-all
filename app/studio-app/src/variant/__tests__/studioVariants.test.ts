import { STUDIO_OPTION_LIST, STUDIO_SHARED_SECTIONS } from '@duncit/utils';

import { STUDIO_APPS } from '../../../variants';
import { currentStudio } from '../currentStudio';
import { STUDIO_APP_BUNDLE, flattenCatalogue } from '@duncit/i18n';

import { STUDIO_APP_IDS, STUDIO_VARIANTS, studioVariantOf } from '@/studio/variant/studioVariants';

let mockExpoConfig: { extra?: { studioApp?: string } } | null = null;
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return mockExpoConfig;
    },
  },
}));

const gigKeys = STUDIO_SHARED_SECTIONS.filter((s) => s.key === 'gigs').flatMap((s) =>
  s.items.map((item) => item.key),
);

describe('STUDIO_VARIANTS', () => {
  it('has one entry per app, keyed by its own id', () => {
    expect(Object.keys(STUDIO_VARIANTS)).toEqual([...STUDIO_APP_IDS]);
    for (const id of STUDIO_APP_IDS) expect(STUDIO_VARIANTS[id].id).toBe(id);
  });

  it('matches the store identity table app.config.js builds from', () => {
    expect(Object.keys(STUDIO_APPS)).toEqual([...STUDIO_APP_IDS]);
    for (const id of STUDIO_APP_IDS) {
      expect(STUDIO_VARIANTS[id].linkPrefix).toBe(`duncit${id}://`);
    }
  });

  it.each([
    ['venue', 'VENUE', 'VENUE_OWNER'],
    ['host', 'HOST', 'HOST'],
    ['club', 'CLUB', 'CLUB_ADMIN'],
    ['brand', 'ECOMM', 'ECOMM_MANAGER'],
  ] as const)('runs the %s app in its studio, for its role', (id, mode, role) => {
    expect(STUDIO_VARIANTS[id]).toMatchObject({ mode, role });
    expect(STUDIO_VARIANTS[id].fullDashboard).toEqual(expect.any(String));
  });

  it('runs Gig Jobs in no studio, open to every member', () => {
    expect(STUDIO_VARIANTS.gig).toMatchObject({ mode: null, role: null, fullDashboard: null });
  });

  it.each(['venue', 'host', 'club', 'brand'] as const)(
    'picks the %s app’s quick actions from its own catalogue',
    (id) => {
      const mode = STUDIO_VARIANTS[id].mode;
      const keys = mode ? STUDIO_OPTION_LIST[mode].map((item) => item.key) : [];
      expect(STUDIO_VARIANTS[id].quickActions.length).toBeGreaterThan(0);
      for (const key of STUDIO_VARIANTS[id].quickActions) expect(keys).toContain(key);
    },
  );

  it('picks Gig Jobs’ quick actions from the shared Gig Jobs section', () => {
    expect(STUDIO_VARIANTS.gig.quickActions).toEqual(gigKeys);
  });
});

describe('studioVariantOf', () => {
  it.each(STUDIO_APP_IDS.map((id) => [id]))('reads "%s"', (id) => {
    expect(studioVariantOf(id)).toBe(STUDIO_VARIANTS[id]);
  });

  it('ignores case and stray spaces', () => {
    expect(studioVariantOf('  Host ')).toBe(STUDIO_VARIANTS.host);
  });

  it.each([[undefined], [null], [''], ['crm'], [42]])(
    'falls back to Venue Studio for %p',
    (raw) => {
      expect(studioVariantOf(raw)).toBe(STUDIO_VARIANTS.venue);
    },
  );
});

it.each(STUDIO_APP_IDS.map((id) => [id]))('ships every word the %s app names', (id) => {
  const shipped = flattenCatalogue(STUDIO_APP_BUNDLE);
  const copy = STUDIO_VARIANTS[id].copy;
  expect(Object.values(copy)).toEqual(
    [
      'name',
      'noAccessTitle',
      'noAccessBody',
      'cta',
      'loginSubtitle',
      'loginChipEvents',
      'loginChipPeople',
      'loginChipPlace',
      'introFindTitle',
      'introFindBody',
      'introMeetTitle',
      'introMeetBody',
      'introTicketTitle',
      'introTicketBody',
    ].map((key) => `studioApp.apps.${id}.${key}`),
  );
  for (const key of Object.values(copy)) expect(shipped[key]).toEqual(expect.any(String));
});

describe('currentStudio', () => {
  it('is the app the build config names', () => {
    mockExpoConfig = { extra: { studioApp: 'brand' } };
    expect(currentStudio()).toBe(STUDIO_VARIANTS.brand);
  });

  it.each([
    ['no studio named', { extra: {} }],
    ['no extra at all', {}],
    ['no config at all', null],
  ])('is Venue Studio with %s', (_case, config) => {
    mockExpoConfig = config;
    expect(currentStudio()).toBe(STUDIO_VARIANTS.venue);
  });
});
