import { describe, expect, it } from 'vitest';
import {
  MY_PUBLIC_PAGE_QUERY,
  PUBLIC_PAGE_POSTER_QUERY,
  PUBLIC_PAGE_RANGES,
  PUBLISH_PUBLIC_PAGE_MUTATION,
  VENUE_TABLE_LABEL_QUERY,
  isOwnPublicPage,
  ownPublicPageNoticeKey,
  podSlugsFromPath,
  publicPageErrorKey,
  publicPageHeadlineKey,
  publicPagePosterFileName,
  publicPageQrFileName,
  publicPageSummary,
  publicPageTableLabelFileName,
  publicPageTableStickersFileName,
  publicPageTiles,
  type PublicPageInsights,
} from '../src/public-page';

const insights = (over: Partial<PublicPageInsights> = {}): PublicPageInsights => ({
  published: true,
  link: { url: 'https://duncit.com/aB3', code: 'aB3', qr_data_url: 'data:image/png;base64,x' },
  stats: { total_clicks: 120, unique_visitors: 80, platforms: [], cities: [] },
  funnel: {
    steps: [
      { step: 'SIGNED_UP', count: 12 },
      { step: 'VIEWED_POD', count: 30 },
      { step: 'PAID', count: 5 },
    ],
    conversion_rate: 6.25,
  },
  ...over,
});

const valueOf = (tiles: ReturnType<typeof publicPageTiles>) => Object.fromEntries(tiles.map((tile) => [tile.key, tile.value]));

describe('publicPageTiles', () => {
  it('lists reach then each funnel step, in order, with stable copy keys', () => {
    const tiles = publicPageTiles(insights());
    expect(tiles.map((tile) => tile.key)).toEqual(['clicks', 'visitors', 'signed-up', 'viewed-pod', 'paid', 'conversion']);
    expect(tiles.map((tile) => tile.labelKey)).toEqual([
      'publicPage.stats.clicks',
      'publicPage.stats.visitors',
      'publicPage.stats.signedUp',
      'publicPage.stats.viewedPod',
      'publicPage.stats.paid',
      'publicPage.stats.conversion',
    ]);
    expect(valueOf(tiles)).toEqual({ clicks: '120', visitors: '80', 'signed-up': '12', 'viewed-pod': '30', paid: '5', conversion: '6.25%' });
  });

  it('reads zero for an unpublished page with no stats or funnel', () => {
    expect(valueOf(publicPageTiles(insights({ published: false, link: null, stats: null, funnel: null })))).toEqual({
      clicks: '0',
      visitors: '0',
      'signed-up': '0',
      'viewed-pod': '0',
      paid: '0',
      conversion: '0%',
    });
  });

  it('reads zero for a funnel step nobody reached yet', () => {
    const tiles = publicPageTiles(insights({ funnel: { steps: [{ step: 'SIGNED_UP', count: 3 }], conversion_rate: 0 } }));
    expect(valueOf(tiles)).toMatchObject({ 'signed-up': '3', 'viewed-pod': '0', paid: '0', conversion: '0%' });
  });
});

describe('publicPageSummary', () => {
  it('counts link opens and bookings, reading zero before anyone visits', () => {
    expect(publicPageSummary(insights())).toEqual({ opens: 120, booked: 5 });
    expect(publicPageSummary(insights({ stats: null, funnel: null }))).toEqual({ opens: 0, booked: 0 });
  });
});

describe('publicPageErrorKey', () => {
  it('explains an unapproved venue and a non-host instead of asking to retry', () => {
    expect(publicPageErrorKey({ graphQLErrors: [{ message: 'x', extensions: { code: 'FAILED_PRECONDITION' } }] }, 'fallback')).toBe(
      'publicPage.card.notApproved',
    );
    expect(publicPageErrorKey({ errors: [{ message: 'x', extensions: { code: 'FORBIDDEN' } }] }, 'fallback')).toBe('publicPage.card.notHost');
  });

  it('falls back for any other failure', () => {
    expect(publicPageErrorKey({ graphQLErrors: [{ message: 'x', extensions: { code: 'INTERNAL' } }] }, 'publicPage.card.loadFailed')).toBe(
      'publicPage.card.loadFailed',
    );
    expect(publicPageErrorKey(new Error('offline'), 'publicPage.card.loadFailed')).toBe('publicPage.card.loadFailed');
    expect(publicPageErrorKey(null, 'fallback')).toBe('fallback');
  });
});

describe('file names', () => {
  it('slugs the page title for the poster and the QR', () => {
    expect(publicPagePosterFileName('  The Turf @ Koramangala! ')).toBe('the-turf-koramangala-poster.pdf');
    expect(publicPageQrFileName('Café Ninety9')).toBe('caf-ninety9-qr.png');
  });

  it('names a title with nothing usable after Duncit', () => {
    expect(publicPagePosterFileName('!!!')).toBe('duncit-poster.pdf');
    expect(publicPageQrFileName('')).toBe('duncit-qr.png');
  });

  it('names the table label like the poster', () => {
    expect(publicPageTableLabelFileName('Dek Cafe')).toBe('dek-cafe-table-label.pdf');
    expect(publicPageTableLabelFileName('')).toBe('duncit-table-label.pdf');
  });

  it('names the per-table stickers like the table label', () => {
    expect(publicPageTableStickersFileName('Dek Cafe')).toBe('dek-cafe-table-stickers.pdf');
    expect(publicPageTableStickersFileName('  The Turf @ Koramangala! ')).toBe('the-turf-koramangala-table-stickers.pdf');
    expect(publicPageTableStickersFileName('')).toBe('duncit-table-stickers.pdf');
  });
});

describe('isOwnPublicPage', () => {
  it('is the owner when the signed-in viewer is the page owner', () => {
    expect(isOwnPublicPage('u1', 'u1')).toBe(true);
  });

  it('is a visitor when the viewer is somebody else', () => {
    expect(isOwnPublicPage('u2', 'u1')).toBe(false);
  });

  it('is a visitor while signed out or before the viewer has loaded', () => {
    expect(isOwnPublicPage(null, 'u1')).toBe(false);
    expect(isOwnPublicPage(undefined, 'u1')).toBe(false);
    expect(isOwnPublicPage('', 'u1')).toBe(false);
  });

  it('is never the owner of a page whose owner is unknown, even with two blanks', () => {
    expect(isOwnPublicPage('u1', null)).toBe(false);
    expect(isOwnPublicPage('', '')).toBe(false);
    expect(isOwnPublicPage(null, undefined)).toBe(false);
  });
});

describe('ownPublicPageNoticeKey', () => {
  it('tells a host why their own page has no request card', () => {
    expect(ownPublicPageNoticeKey('HOST')).toBe('publicPage.owner.hostNotice');
  });

  it('tells a venue owner why their own menu takes no order', () => {
    expect(ownPublicPageNoticeKey('VENUE')).toBe('publicPage.owner.venueNotice');
  });
});

describe('publicPageHeadlineKey', () => {
  it('invites guests to the menu as well as the pods at a venue that serves food', () => {
    expect(publicPageHeadlineKey('VENUE', true)).toBe('publicPage.poster.venueFoodHeadline');
  });

  it('keeps the pods-only line for a venue without a menu', () => {
    expect(publicPageHeadlineKey('VENUE', false)).toBe('publicPage.poster.venueHeadline');
  });

  it('never mentions a menu on a host page, whatever it is told', () => {
    expect(publicPageHeadlineKey('HOST', false)).toBe('publicPage.poster.hostHeadline');
    expect(publicPageHeadlineKey('HOST', true)).toBe('publicPage.poster.hostHeadline');
  });
});

describe('the table label document', () => {
  it('asks for one venue label with its headline', () => {
    expect(VENUE_TABLE_LABEL_QUERY).toContain('myVenueTableLabelPdfBase64(venue_id: $venueId, headline: $headline)');
  });

  it('reads whether the page shows a food menu with its link', () => {
    expect(MY_PUBLIC_PAGE_QUERY).toContain('offers_food');
  });
});

describe('podSlugsFromPath', () => {
  it('finds the club and pod a sign-in should return to, decoded', () => {
    expect(podSlugsFromPath('/club/run%20club/pod/sunday-5k?ref=x#top')).toEqual({ clubSlug: 'run club', podSlug: 'sunday-5k' });
    expect(podSlugsFromPath('/club/a/pod/b/checkout')).toEqual({ clubSlug: 'a', podSlug: 'b' });
  });

  it('is null for any other path', () => {
    expect(podSlugsFromPath('/club/a')).toBeNull();
    expect(podSlugsFromPath('/venue/a/pod/b')).toBeNull();
    expect(podSlugsFromPath('')).toBeNull();
    expect(podSlugsFromPath(null)).toBeNull();
    expect(podSlugsFromPath(undefined)).toBeNull();
  });
});

describe('documents and ranges', () => {
  it('ask the API for the owner page by kind and reference', () => {
    expect(MY_PUBLIC_PAGE_QUERY).toContain('myPublicPage(kind: $kind, ref_id: $refId, days: $days)');
    expect(PUBLISH_PUBLIC_PAGE_MUTATION).toContain('publishPublicPage(kind: $kind, ref_id: $refId)');
    expect(PUBLIC_PAGE_POSTER_QUERY).toContain('myPublicPagePosterPdfBase64(kind: $kind, ref_id: $refId, copy: $copy)');
  });

  it('offer week, month, quarter and all time', () => {
    expect(PUBLIC_PAGE_RANGES.map((range) => range.days)).toEqual([7, 30, 90, 0]);
  });
});
