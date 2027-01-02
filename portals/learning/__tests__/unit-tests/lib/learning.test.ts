import { describe, expect, it, vi } from 'vitest';
import { fallbackT } from '@duncit/shell';
import {
  absoluteUrl,
  cardPercent,
  errorCodeOf,
  groupByPlaylist,
  initialsOf,
  isDone,
  isLearningManager,
  matchesSlug,
  isStarted,
  percentOf,
  playlistLinkPath,
  roleName,
  playlistPath,
  playlistSlug,
  portalName,
  portalPath,
  userReportPath,
  watchPath,
} from '../../../src/lib/learning';
import type { LearningCard } from '../../../src/lib/types';

const card = (id: string, over: Partial<LearningCard> = {}): LearningCard => ({
  id,
  title: `Video ${id}`,
  thumbnail_url: `https://cdn.test/${id}.jpg`,
  duration_sec: 60,
  language: 'en',
  playlist: null,
  portal: 'crm',
  pair_key: null,
  view_count: 0,
  like_count: 0,
  comment_count: 0,
  watched_by_me: false,
  my_progress: null,
  ...over,
});

describe('isLearningManager', () => {
  it('is true for SUPER_ADMIN and LEARNING_MANAGER only', () => {
    expect(isLearningManager(['SUPPORT', 'LEARNING_MANAGER'])).toBe(true);
    expect(isLearningManager(['SUPER_ADMIN'])).toBe(true);
    expect(isLearningManager(['SUPPORT'])).toBe(false);
  });

  it('is false when the roles are not known yet', () => {
    expect(isLearningManager(null)).toBe(false);
    expect(isLearningManager(undefined)).toBe(false);
  });
});

describe('errorCodeOf', () => {
  it('reads the code from a GraphQL error or from an errors list', () => {
    expect(errorCodeOf({ graphQLErrors: [{ extensions: { code: 'FORBIDDEN' } }] })).toBe('FORBIDDEN');
    expect(errorCodeOf({ errors: [{ extensions: { code: 'NOT_FOUND' } }] })).toBe('NOT_FOUND');
  });

  it('is undefined when there is no code, or it is not text', () => {
    expect(errorCodeOf(new Error('x'))).toBeUndefined();
    expect(errorCodeOf(null)).toBeUndefined();
    expect(errorCodeOf({ errors: [{ extensions: { code: 7 } }] })).toBeUndefined();
  });
});

describe('addresses', () => {
  it('builds the path of a console, a playlist, a person and a video', () => {
    expect(portalPath('crm')).toBe('/p/crm');
    expect(playlistPath('crm', 'follow-ups')).toBe('/p/crm/list/follow-ups');
    expect(userReportPath('u 1')).toBe('/team/u%201');
    expect(watchPath('a')).toBe('/watch/a');
  });

  it('adds only the options that are given to the video address', () => {
    expect(watchPath('a', { t: 61.9, list: 'basics', portal: 'crm', c: 'c1' })).toBe('/watch/a?t=61&list=basics&p=crm&c=c1');
    expect(watchPath('a', { t: 0, list: null, portal: null })).toBe('/watch/a');
  });

  it('makes a full address from a path', () => {
    expect(absoluteUrl('/p/crm', 'https://learning.test')).toBe('https://learning.test/p/crm');
    expect(absoluteUrl('/p/crm')).toBe(`${globalThis.location.origin}/p/crm`);
  });

  it('leaves the path as it is where there is no page address to take an origin from', () => {
    vi.stubGlobal('location', undefined);
    expect(absoluteUrl('/p/crm')).toBe('/p/crm');
  });
});

describe('playlistSlug and matchesSlug', () => {
  it('lowercases and joins runs of other characters with one dash', () => {
    expect(playlistSlug('  Calling Basics & Follow-ups!  ')).toBe('calling-basics-follow-ups');
  });

  it('drops accents from Latin letters and never ends or starts with a dash', () => {
    expect(playlistSlug('Café Basics')).toBe('cafe-basics');
    expect(playlistSlug('--Café--')).toBe('cafe');
  });

  it('matches a label with the slug of its own address, and with the label typed as a slug', () => {
    expect(matchesSlug('Calling Basics', 'calling-basics')).toBe(true);
    expect(matchesSlug('Calling Basics', 'Calling Basics')).toBe(true);
    expect(matchesSlug('Calling Basics', 'other')).toBe(false);
    expect(matchesSlug(null, 'x')).toBe(false);
  });
});

describe('started, short links, old slugs and role names', () => {
  it('calls a video started once opened or partly covered, until the server says it is done', () => {
    const progress = (watched_pct: number, completed = false) => ({ position_sec: 1, watched_pct, completed, watch_seconds: 1 });
    expect(isStarted(card('a'))).toBe(false);
    expect(isStarted(card('a', { watched_by_me: true }))).toBe(true);
    expect(isStarted(card('a', { my_progress: progress(10) }))).toBe(true);
    expect(isStarted(card('a', { my_progress: progress(0) }))).toBe(false);
    expect(isStarted(card('a', { watched_by_me: true, my_progress: progress(100, true) }))).toBe(false);
  });

  it("builds a playlist's short permanent address from one of its videos", () => {
    expect(playlistLinkPath('a b')).toBe('/l/a%20b');
  });

  it('keeps Hindi matras in a slug, and still matches the links shared without them', () => {
    expect(playlistSlug('कॉल करना')).toBe('कॉल-करना');
    expect(matchesSlug('कॉल करना', 'कॉल-करना')).toBe(true);
    expect(matchesSlug('कॉल करना', 'क-ल-करन')).toBe(true);
  });

  it('words a role key, keeping its short words in capitals', () => {
    expect(roleName('CRM_MANAGER')).toBe('CRM Manager');
    expect(roleName('SUPER_ADMIN')).toBe('Super Admin');
  });
});

describe('portalName', () => {
  it("uses the server's label when it sends one", () => {
    expect(portalName(fallbackT, { portal: 'crm', label: 'CRM & Calling' })).toBe('CRM & Calling');
  });

  it('falls back to the shipped name, then to the key itself', () => {
    expect(portalName(fallbackT, { portal: 'finance', label: null })).toBe('Finance');
    expect(portalName(fallbackT, { portal: 'legal', label: '' })).toBe('legal');
  });
});

describe('isDone and cardPercent', () => {
  it('is done only when the server counted it complete, never because it was opened', () => {
    expect(isDone(card('a'))).toBe(false);
    expect(isDone(card('a', { watched_by_me: true }))).toBe(false);
    expect(isDone(card('a', { my_progress: { position_sec: 1, watched_pct: 10, completed: true, watch_seconds: 5 } }))).toBe(true);
  });

  it('is 100 once done, else the watched share kept within 0 and 100', () => {
    expect(cardPercent(card('a', { watched_by_me: true }))).toBe(0);
    expect(cardPercent(card('a'))).toBe(0);
    const progress = (watched_pct: number) => card('a', { my_progress: { position_sec: 1, watched_pct, completed: false, watch_seconds: 1 } });
    expect(cardPercent(progress(42))).toBe(42);
    expect(cardPercent(progress(140))).toBe(100);
    expect(cardPercent(progress(-5))).toBe(0);
    expect(cardPercent(progress(Number.NaN))).toBe(0);
  });
});

describe('groupByPlaylist', () => {
  it('groups videos by playlist in first-seen order, counts done and length, and puts the unfiled ones last', () => {
    const sections = groupByPlaylist([
      card('a', { playlist: 'Basics', duration_sec: 100, my_progress: { position_sec: 100, watched_pct: 100, completed: true, watch_seconds: 100 } }),
      card('b'),
      card('c', { playlist: 'Follow ups', duration_sec: 30 }),
      card('d', { playlist: ' Basics ', duration_sec: 20 }),
    ]);

    expect(sections.map((section) => [section.label, section.slug, section.cards.length, section.done, section.seconds])).toEqual([
      ['Basics', 'basics', 2, 1, 120],
      ['Follow ups', 'follow-ups', 1, 0, 30],
      [null, '', 1, 0, 60],
    ]);
  });

  it('answers no sections for no videos', () => {
    expect(groupByPlaylist([])).toEqual([]);
  });
});

describe('percentOf and initialsOf', () => {
  it('rounds done out of total and answers 0 for an empty total', () => {
    expect(percentOf(1, 3)).toBe(33);
    expect(percentOf(5, 0)).toBe(0);
  });

  it('takes the first and last initial, or one for a single name, or a question mark for none', () => {
    expect(initialsOf('Riya Sen Gupta')).toBe('RG');
    expect(initialsOf('  riya ')).toBe('R');
    expect(initialsOf('   ')).toBe('?');
  });
});
