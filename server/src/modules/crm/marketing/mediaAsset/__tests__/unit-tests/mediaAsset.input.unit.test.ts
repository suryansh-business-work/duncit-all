/**
 * What may be sent to add or change a Media Library image: names, kinds and
 * tags are held to the same bounds for the console form and an MCP client,
 * and every refusal names the field it is about.
 */
import { GraphQLError } from 'graphql';
import { normalizeTags, parseAdd, parseUpdate } from '../../mediaAsset.input';

const refusal = (run: () => unknown): GraphQLError => {
  try {
    run();
  } catch (error) {
    if (error instanceof GraphQLError) return error;
    throw error;
  }
  throw new Error('expected a refusal');
};

describe('normalizeTags', () => {
  it('trims, squeezes spaces, drops blanks and keeps the first spelling of a repeat', () => {
    expect(normalizeTags(['  Diwali ', 'diwali', '', '   ', 'Night   life', 'DIWALI'])).toEqual(['Diwali', 'Night life']);
  });

  it('reads a missing list as no tags', () => {
    expect(normalizeTags(null)).toEqual([]);
    expect(normalizeTags(undefined)).toEqual([]);
  });
});

describe('parseAdd', () => {
  const valid = { name: '  Club logo ', kind: 'LOGO', url: ' https://ik.imagekit.io/x/logo.png ', tags: ['brand', ' Brand '] };

  it('takes a named, filed image link and tidies it', () => {
    expect(parseAdd(valid)).toEqual({ name: 'Club logo', kind: 'LOGO', url: 'https://ik.imagekit.io/x/logo.png', tags: ['brand'] });
  });

  it('takes no tags at all', () => {
    expect(parseAdd({ ...valid, tags: null }).tags).toEqual([]);
  });

  it.each([
    [{ name: '   ' }, 'name: Give the image a name.'],
    [{ name: 'n'.repeat(81) }, 'name: A name is at most 80 characters.'],
    [{ kind: 'VIDEO' }, 'kind: Pick LOGO, BACKGROUND, PHOTO or STICKER.'],
    [{ url: '' }, 'url: Give the image.'],
    [{ url: `https://x.test/${'a'.repeat(2048)}` }, 'url: That link is too long.'],
    [{ tags: Array.from({ length: 11 }, (_, i) => `t${i}`) }, 'tags: At most 10 tags.'],
    [{ tags: ['t'.repeat(31)] }, 'tags: A tag is at most 30 characters.'],
  ])('refuses %p', (change, message) => {
    const error = refusal(() => parseAdd({ ...valid, ...change }));
    expect(error.message).toBe(message);
    expect(error.extensions.code).toBe('BAD_USER_INPUT');
    expect(error.extensions.field).toBe(message.split(':')[0]);
  });

  it('accepts exactly 10 tags of 30 characters and an 80-character name', () => {
    const tags = Array.from({ length: 10 }, (_, i) => `${i}`.padEnd(30, 'x'));
    expect(parseAdd({ ...valid, name: 'n'.repeat(80), tags }).tags).toHaveLength(10);
  });

  it('lists every bad field at once', () => {
    const error = refusal(() => parseAdd({ name: '', kind: 'X', url: '' }));
    expect(error.message.split('\n')).toEqual(['name: Give the image a name.', 'kind: Pick LOGO, BACKGROUND, PHOTO or STICKER.', 'url: Give the image.']);
  });
});

describe('parseUpdate', () => {
  it('takes a new name, kind and tags', () => {
    expect(parseUpdate({ name: 'Sticker', kind: 'STICKER', tags: [] })).toEqual({ name: 'Sticker', kind: 'STICKER', tags: [] });
  });

  it('refuses a missing kind', () => {
    expect(refusal(() => parseUpdate({ name: 'x', tags: [] })).message).toBe('kind: Pick LOGO, BACKGROUND, PHOTO or STICKER.');
  });
});
