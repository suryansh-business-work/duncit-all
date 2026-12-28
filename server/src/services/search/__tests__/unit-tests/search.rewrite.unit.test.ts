import { FULL_NAME } from '@utils/user-search';
import { searchMetrics } from '../../search.metrics';
import { SEARCH_ENTITIES } from '../../search.registry';
import { rewriteFilter, searchedText, searchesText, type Filter } from '../../search.rewrite';

const matchIds = jest.fn(async (fields: readonly string[], term: string) => [`${fields.join('+')}:${term}`]);
const rewrite = (filter: Filter, entity = 'Club') => rewriteFilter(entity, SEARCH_ENTITIES[entity], filter, matchIds);

beforeEach(() => searchMetrics.reset());

describe('searchedText', () => {
  it.each([
    ['a regex', /yoga/i, 'yoga'],
    ['an escaped regex', /a\.b\+c/i, 'a.b+c'],
    ['a $regex string', { $regex: 'c\\+\\+', $options: 'i' }, 'c++'],
    ['a $regex holding a regex', { $regex: /yoga/, $options: 'i' }, 'yoga'],
  ])('reads the text of %s', (_label, condition, text) => {
    expect(searchedText(condition)).toBe(text);
  });

  it.each([
    ['a plain value', 'yoga'],
    ['null', null],
    ['a case-sensitive regex', /yoga/],
    ['an anchored regex', /^yoga/i],
    ['a character class', /\d/i],
    ['an empty regex', new RegExp('', 'i')],
    ['only spaces', /   /i],
    ['a pattern ending in a backslash', { $regex: 'yoga\\', $options: 'i' }],
    ['a $regex without options', { $regex: 'yoga' }],
    ['a $regex with another condition', { $regex: 'yoga', $options: 'i', $ne: 'x' }],
    ['a $regex that is not text', { $regex: 5, $options: 'i' }],
    ['a date', new Date()],
  ])('leaves %s alone', (_label, condition) => {
    expect(searchedText(condition)).toBeNull();
  });
});

describe('searchesText', () => {
  it('sees a search at any depth, and none in ordinary filters', () => {
    expect(searchesText({ $and: [{ is_active: true }, { $or: [{ club_name: /yoga/i }] }] })).toBe(true);
    expect(searchesText({ $expr: { $regexMatch: {} } })).toBe(true);
    expect(searchesText({ $expr: { $gt: ['$a', '$b'] }, city: 'Lucknow', $or: 'nonsense', $and: [null] })).toBe(false);
    expect(searchesText(Object.assign(Object.create(null), { club_name: /yoga/i }))).toBe(true);
  });
});

describe('rewriteFilter', () => {
  it('asks once for one text over several fields, in the registry order, and keeps the rest', async () => {
    const filter = { is_active: true, $or: [{ locality: /yoga/i }, { club_name: /yoga/i }, { club_name: /yoga/i }, { city: 'Lucknow' }, null] };
    await expect(rewrite(filter)).resolves.toEqual({
      is_active: true,
      $or: [{ _id: { $in: ['club_name+locality:yoga'] } }, { city: 'Lucknow' }, null],
    });
    expect(matchIds).toHaveBeenCalledTimes(1);
  });

  it('keeps two different texts, and a branch with more than one condition, apart', async () => {
    await expect(rewrite({ $or: [{ club_name: /yoga/i }, { club_name: /gym/i }, { club_name: /art/i, is_active: true }] })).resolves.toEqual({
      $or: [{ _id: { $in: ['club_name:yoga'] } }, { _id: { $in: ['club_name:gym'] } }, { $and: [{ is_active: true }, { _id: { $in: ['club_name:art'] } }] }],
    });
  });

  it('never replaces an _id condition the caller already has', async () => {
    await expect(rewrite({ _id: 'mine', club_name: /yoga/i })).resolves.toEqual({ $and: [{ _id: 'mine' }, { _id: { $in: ['club_name:yoga'] } }] });
    await expect(rewrite({ club_name: /yoga/i })).resolves.toEqual({ $and: [{ _id: { $in: ['club_name:yoga'] } }] });
  });

  it('follows $and, and leaves other operators as they are', async () => {
    const nor = [{ club_name: /x/i }];
    await expect(rewrite({ $and: [{ a: 1 }, { club_name: /yoga/i }], $nor: nor })).resolves.toEqual({
      $and: [{ a: 1 }, { $and: [{ _id: { $in: ['club_name:yoga'] } }] }],
      $nor: nor,
    });
  });

  it('leaves a field nobody indexed to MongoDB and counts it', async () => {
    await expect(rewrite({ code: /ABCD/i }, 'GiftCard')).resolves.toEqual({ code: /ABCD/i });
    expect(matchIds).not.toHaveBeenCalled();
    expect(searchMetrics.snapshot().not_indexed).toEqual([{ name: 'GiftCard.code', count: 1 }]);
  });

  it('answers a full-name match from its computed field', async () => {
    const named = (over: Record<string, unknown>) => ({ $expr: { $regexMatch: { input: FULL_NAME, regex: 'asha v', options: 'i', ...over } } });
    await expect(rewrite(named({}), 'User')).resolves.toEqual({ $and: [{ _id: { $in: ['full_name:asha v'] } }] });
    for (const over of [{ options: '' }, { regex: 5 }, { regex: '^asha' }, { input: '$other' }]) {
      await expect(rewrite(named(over), 'User')).resolves.toEqual(named(over));
    }
    await expect(rewrite(named({}), 'Club')).resolves.toEqual(named({}));
    const odd = { $or: [{ $expr: { $regexMatch: 'x' } }, { $expr: 'y' }] };
    await expect(rewrite(odd, 'User')).resolves.toEqual(odd);
  });
});
