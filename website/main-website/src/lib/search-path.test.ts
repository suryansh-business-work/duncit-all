import { describe, expect, it } from 'vitest';
import { MAX_SLUG_CHARS, queryFromSlug, searchAnswer, searchPath, searchSlug, searchTextFrom } from './search-path';

describe('searchSlug', () => {
  it('joins words with dashes, dropping punctuation and case', () => {
    expect(searchSlug('  Board Games, LUCKNOW!  ')).toBe('board-games-lucknow');
    expect(searchSlug('?? --')).toBe('');
  });

  it('keeps other scripts whole', () => {
    expect(searchSlug('क्रिकेट क्लब')).toBe('क्रिकेट-क्लब');
  });

  it('never ends on a dash, even when the length cuts between words', () => {
    const slug = searchSlug(`${'a'.repeat(MAX_SLUG_CHARS - 1)} next`);
    expect(slug).toBe('a'.repeat(MAX_SLUG_CHARS - 1));
    expect(searchSlug('b'.repeat(200))).toHaveLength(MAX_SLUG_CHARS);
  });
});

describe('searchPath', () => {
  it('has no %20 or + in it', () => {
    expect(searchPath('board games')).toBe('/search/board-games');
    expect(searchPath('  ')).toBe('/search');
  });

  it('encodes other scripts so the address can travel in a header', () => {
    expect(searchPath('चाय')).toBe(`/search/${encodeURI('चाय')}`);
  });
});

describe('searchTextFrom', () => {
  it('reads the slug, else the q a plain form sent', () => {
    expect(searchTextFrom('/search/board-games/', '')).toBe('board games');
    expect(searchTextFrom('/search', '?q=Board+Games')).toBe('board games');
    expect(searchTextFrom(`/search/${encodeURI('चाय')}`, '')).toBe('चाय');
  });

  it('is empty for the bare page and for an address that cannot be read', () => {
    expect(searchTextFrom('/search', '')).toBe('');
    expect(searchTextFrom('/search/%E0%A4', '')).toBe('');
    expect(queryFromSlug('a--b')).toBe('a b');
  });
});

describe('searchAnswer', () => {
  it('leaves every other address alone', () => {
    expect(searchAnswer('/searching', '')).toBe('NONE');
    expect(searchAnswer('/about', '?q=x')).toBe('NONE');
  });

  it('serves the page for the bare address and for a slug', () => {
    expect(searchAnswer('/search', '')).toBe('PAGE');
    expect(searchAnswer('/search/', '?in=pods')).toBe('PAGE');
    expect(searchAnswer('/search/board-games', '')).toBe('PAGE');
    expect(searchAnswer(`/search/${encodeURI('चाय')}`, '')).toBe('PAGE');
  });

  it('moves any other spelling to the slug, keeping the other parameters', () => {
    expect(searchAnswer('/search', '?q=Board+Games&in=pods')).toEqual({ redirect: '/search/board-games?in=pods' });
    expect(searchAnswer('/search/Board%20Games', '')).toEqual({ redirect: '/search/board-games' });
    expect(searchAnswer('/search/board-games/', '')).toEqual({ redirect: '/search/board-games' });
    expect(searchAnswer('/search', '?q=')).toEqual({ redirect: '/search' });
    expect(searchAnswer('/search/%E0%A4', '')).toEqual({ redirect: '/search' });
  });
});
