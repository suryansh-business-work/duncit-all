import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { ShortLinkModel } from '../../shortLink.model';
import {
  RESERVED_LINK_PATHS,
  checkCustomCode,
  claimCustomCode,
  customCodeError,
  customCodeProblem,
  normaliseCustomCode,
} from '../../shortLink.customCode';
import { isCustomCode } from '../../shortLink.codes';

const WEBSITE = resolve(__dirname, '../../../../../../../website/main-website');

/** Every top-level name a folder serves at duncit.com/<name>, extension dropped. */
const topLevelNames = (dir: string) =>
  readdirSync(resolve(WEBSITE, dir)).map((name) => name.replace(/\.(astro|ts|md|mdx|html)$/, ''));

afterEach(() => jest.restoreAllMocks());

describe('RESERVED_LINK_PATHS', () => {
  // The website serves its own pages before it treats a path as a link, so a
  // link given a page's path would never open. A new page must be listed.
  it('holds every page and public folder of duncit.com that a link path could spell', () => {
    const names = [...topLevelNames('src/pages'), ...topLevelNames('public')].filter(isCustomCode);
    expect(names.length).toBeGreaterThan(10);
    const missing = names.filter((name) => !RESERVED_LINK_PATHS.has(name));
    expect(missing).toEqual([]);
  });

  it('lists only paths a marketer could otherwise pick', () => {
    expect([...RESERVED_LINK_PATHS].filter((path) => !isCustomCode(path))).toEqual([]);
  });
});

describe('normaliseCustomCode', () => {
  it('trims and lowercases, so one path has one spelling', () => {
    expect(normaliseCustomCode('  Diwali-Sale ')).toBe('diwali-sale');
  });
});

describe('customCodeProblem', () => {
  it('refuses a malformed path without asking the database', async () => {
    const exists = jest.spyOn(ShortLinkModel, 'exists');
    expect(await customCodeProblem('ab')).toBe('INVALID');
    expect(await customCodeProblem('diwali sale')).toBe('INVALID');
    expect(exists).not.toHaveBeenCalled();
  });

  it('refuses a page of the website without asking the database', async () => {
    const exists = jest.spyOn(ShortLinkModel, 'exists');
    expect(await customCodeProblem('about')).toBe('RESERVED');
    expect(await customCodeProblem('venue-kit')).toBe('RESERVED');
    expect(await customCodeProblem('search')).toBe('RESERVED');
    expect(exists).not.toHaveBeenCalled();
  });

  it('answers TAKEN when another link has the path, and null when it is free', async () => {
    const exists = jest.spyOn(ShortLinkModel, 'exists').mockResolvedValueOnce({ _id: 'x' } as never);
    expect(await customCodeProblem('diwali-sale')).toBe('TAKEN');
    exists.mockResolvedValueOnce(null as never);
    expect(await customCodeProblem('diwali-sale')).toBeNull();
    expect(exists).toHaveBeenCalledWith({ code: 'diwali-sale' });
  });
});

describe('checkCustomCode and claimCustomCode', () => {
  it('answers for the stored spelling', async () => {
    jest.spyOn(ShortLinkModel, 'exists').mockResolvedValue(null as never);
    expect(await checkCustomCode(' Diwali-Sale ')).toEqual({ code: 'diwali-sale', available: true, problem: null });
    expect(await claimCustomCode(' Diwali-Sale ')).toBe('diwali-sale');
  });

  it('throws the reason as a field error the console can show', async () => {
    jest.spyOn(ShortLinkModel, 'exists').mockResolvedValue({ _id: 'x' } as never);
    await expect(claimCustomCode('diwali-sale')).rejects.toMatchObject({
      message: expect.stringMatching(/already used/i),
      extensions: { code: 'BAD_USER_INPUT', field: 'code', reason: 'TAKEN' },
    });
    await expect(claimCustomCode('about')).rejects.toThrow(/page on the Duncit website/i);
    await expect(claimCustomCode('a')).rejects.toThrow(/3 to 40 lowercase/i);
  });

  it('names each problem in its own words', () => {
    const messages = (['INVALID', 'RESERVED', 'TAKEN'] as const).map((problem) => customCodeError(problem).message);
    expect(new Set(messages).size).toBe(3);
  });
});
