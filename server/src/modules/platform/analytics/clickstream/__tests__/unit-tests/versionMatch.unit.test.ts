import { compareVersions, isVersionPattern, matchesVersion } from '../../config/versionMatch';

describe('compareVersions', () => {
  it('compares part by part as numbers, not as text', () => {
    expect(compareVersions('1.10.0', '1.9.9')).toBeGreaterThan(0);
    expect(compareVersions('1.9', '1.10')).toBeLessThan(0);
    expect(compareVersions('1.87.0', '1.87.0')).toBe(0);
  });

  it('counts a missing or unreadable part as 0', () => {
    expect(compareVersions('1.87', '1.87.0')).toBe(0);
    expect(compareVersions('1.x', '1.0')).toBe(0);
    expect(compareVersions(' 2.0 ', '2')).toBe(0);
  });
});

describe('matchesVersion', () => {
  it('matches an exact version and nothing longer', () => {
    expect(matchesVersion('1.87.1264', '1.87.1264')).toBe(true);
    expect(matchesVersion('1.87.1264', '1.87.12640')).toBe(false);
    expect(matchesVersion('1.87.1264', ' 1.87.1264 ')).toBe(true);
  });

  it('matches a .* prefix on whole parts only', () => {
    expect(matchesVersion('1.87.*', '1.87.0')).toBe(true);
    expect(matchesVersion('1.87.*', '1.87.1264')).toBe(true);
    expect(matchesVersion('1.87.*', '1.870.1')).toBe(false);
    expect(matchesVersion('1.87.*', '1.88.0')).toBe(false);
  });

  it.each([
    ['>=1.87.0', '1.87.0', true],
    ['>=1.87.0', '1.90', true],
    ['>=1.87.0', '1.86.99', false],
    ['>1.87.0', '1.87', false],
    ['>1.87.0', '1.87.1', true],
    ['<=1.90', '1.90.0', true],
    ['<=1.90', '1.90.1', false],
    ['<1.90', '1.90.0', false],
    ['<1.90', '1.89.999', true],
  ])('%s against %s is %s', (pattern, version, expected) => {
    expect(matchesVersion(pattern, version)).toBe(expected);
  });

  it('needs every term of a combined pattern to hold', () => {
    expect(matchesVersion('>=1.80 <1.90', '1.85.3')).toBe(true);
    expect(matchesVersion('>=1.80 <1.90', '1.90.0')).toBe(false);
    expect(matchesVersion('>=1.80   <1.90', '1.79')).toBe(false);
  });

  it('never matches an unknown version or an empty pattern', () => {
    expect(matchesVersion('>=0', '')).toBe(false);
    expect(matchesVersion('   ', '1.0.0')).toBe(false);
  });
});

describe('isVersionPattern', () => {
  it.each(['1.87.1264', '1.87.*', '>=1.87.0', '<2', '>=1.80 <1.90', '>=1 <2 >=1.1 <1.9', '1.2.3.4', '123456.1'])('accepts %s', (pattern) => {
    expect(isVersionPattern(pattern)).toBe(true);
  });

  it.each([
    ['', 'empty'],
    ['*', 'a bare wildcard'],
    ['1.*.3', 'a wildcard in the middle'],
    ['>=1.*', 'a comparator with a wildcard'],
    ['abc', 'words'],
    ['1.2.3.4.5', 'five parts'],
    ['1 2 3 4 5', 'five terms'],
    ['1234567', 'a part of seven digits'],
    ['>= 1.87', 'a comparator split from its version'],
    ['1..2', 'an empty part'],
  ])('refuses %s (%s)', (pattern) => {
    expect(isVersionPattern(pattern)).toBe(false);
  });
});
