/**
 * The backfill pairs only what the file names prove, never replaces a pair key
 * or a size, and lists everything else for a person to decide.
 */
import { planBackfill, type BackfillRow } from '../../learning.backfill.plan';

const file = (name: string) => `https://server.duncit.test/media/uuid-${name}`;
const row = (id: string, code: string, language: string, over: Partial<BackfillRow> = {}): BackfillRow => ({
  id,
  title: id,
  portal: 'crm',
  playlist: 'Basics',
  sort_order: 1,
  language,
  pair_key: null,
  size_bytes: 0,
  video_url: file(`${code}.${language}.mp4`),
  thumbnail_url: file(`${code}.${language}.thumbnail.jpg`),
  ...over,
});
const reasons = (rows: BackfillRow[]) => Object.fromEntries(planBackfill(rows, new Map()).unsure.map((item) => [item.id, item.reason]));

describe('planBackfill', () => {
  it('pairs the two recordings that name one code, from the video or else the thumbnail', () => {
    const plan = planBackfill([row('en', 'CRM-001', 'en'), row('hi', 'CRM-001', 'hi', { video_url: file('lesson.mp4') })], new Map());
    expect(plan.pairs).toEqual([{ code: 'CRM-001', portal: 'crm', ids: ['en', 'hi'] }]);
    expect(plan.unsure).toEqual([]);
  });

  it('gives the key only to the recording without it, and counts a finished pair', () => {
    const half = planBackfill([row('en', 'CRM-001', 'en', { pair_key: 'CRM-001' }), row('hi', 'CRM-001', 'hi')], new Map());
    expect(half.pairs).toEqual([{ code: 'CRM-001', portal: 'crm', ids: ['hi'] }]);
    const done = planBackfill([row('en', 'CRM-001', 'en', { pair_key: 'CRM-001' }), row('hi', 'CRM-001', 'hi', { pair_key: 'CRM-001' })], new Map());
    expect(done).toMatchObject({ pairs: [], already_paired: 1 });
  });

  it('writes nothing for anything less than certain, and says why', () => {
    expect(reasons([row('a', 'CRM-001', 'en')])).toEqual({ a: 'Only one language carries this code' });
    expect(Object.values(reasons([row('a', 'CRM-001', 'en'), row('b', 'CRM-001', 'en')]))).toContain('More than one recording of a language carries this code');
    expect(reasons([row('a', 'CRM-001', 'en'), row('b', 'CRM-001', 'hi', { portal: 'finance' })]).a).toBe('The two languages are under different portals');
    expect(reasons([row('a', 'CRM-001', 'en', { pair_key: 'OLD' }), row('b', 'CRM-001', 'hi')])).toEqual({ b: 'A recording already has another pair key' });
    const third = [row('a', 'CRM-001', 'en'), row('b', 'CRM-001', 'hi'), row('c', 'x', 'en', { pair_key: 'CRM-001', video_url: file('c.mp4'), thumbnail_url: '' })];
    expect(reasons(third).a).toBe('The code is already the pair key of another recording');
    expect(reasons([row('a', 'CRM-001', 'en', { thumbnail_url: file('CRM-002.en.thumbnail.jpg') })]).a).toBe('The video and the thumbnail name different codes');
    expect(reasons([row('a', 'CRM-001', 'en', { language: 'hi' })]).a).toBe('The file name says en, the row says hi');
    expect(reasons([row('a', 'x', 'en', { video_url: file('a.mp4'), thumbnail_url: '' })]).a).toBe('No code in the file name');
  });

  it('suggests the unpaired recording of the other language at the same place in the same console', () => {
    const bare = { video_url: file('a.mp4'), thumbnail_url: '' };
    const plan = planBackfill(
      [row('en', 'x', 'en', bare), row('hi', 'x', 'hi', bare), row('far', 'x', 'hi', { ...bare, sort_order: 2 }), row('other', 'x', 'hi', { ...bare, portal: 'finance' })],
      new Map()
    );
    expect(plan.unsure.find((item) => item.id === 'en')?.suggestions).toEqual(['hi']);
  });

  it('fills only a missing size, from the upload’s record, and names what has none', () => {
    const rows = [
      row('en', 'CRM-001', 'en', { video_url: `${file('CRM-001.en.mp4')}?v=2` }),
      row('hi', 'CRM-001', 'hi'),
      row('sized', 'CRM-002', 'en', { size_bytes: 9 }),
    ];
    const plan = planBackfill(rows, new Map([[file('CRM-001.en.mp4'), 50], [file('CRM-002.en.mp4'), 60]]));
    expect(plan.sizes).toEqual([{ id: 'en', size_bytes: 50 }]);
    expect(plan.no_size).toEqual(['hi']);
  });
});
