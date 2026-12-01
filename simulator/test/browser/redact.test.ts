import { describe, expect, it } from 'vitest';
import { safeText, safeUrl } from '../../src/browser/redact.ts';

describe('safeText', () => {
  it.each([
    ['write to rahul.k+pods@duncit.com today', 'write to [contact] today'],
    ['pay rahul@okhdfc now', 'pay [contact] now'],
    ['call +91 98765 43210', 'call [number]'],
    ['card 4111-1111-1111-1111', 'card [number]'],
    ['account 123456789', 'account [number]'],
    ['Authorization: Bearer abc.def-ghi_jkl', 'Authorization: [redacted]'],
    ['token eyJhbGciOiJI.eyJzdWIiOiIx.c2lnbmF0dXJl', 'token [redacted]'],
    [`key ${'a1B2'.repeat(12)}`, 'key [redacted]'],
  ])('%s', (raw, expected) => {
    expect(safeText(raw)).toBe(expected);
  });

  it('leaves ordinary words, prices, dates and short ids alone', () => {
    const text = 'Pod 1234 on 12 Dec costs 499 for 8 people';
    expect(safeText(text)).toBe(text);
    expect(safeText(`id ${'a'.repeat(47)}`)).toBe(`id ${'a'.repeat(47)}`);
  });

  it('hides every match, not only the first', () => {
    expect(safeText('a1@bb.com and c2@dd.com')).toBe('[contact] and [contact]');
  });

  it('caps the text, and says it was cut', () => {
    expect(safeText('one two '.repeat(100))).toBe(`${'one two '.repeat(100).slice(0, 500)}…`);
    expect(safeText('abcdef', 3)).toBe('abc…');
    expect(safeText('abc', 3)).toBe('abc');
  });

  it('hides before it cuts, so a cut never leaves half a number', () => {
    expect(safeText('ring 9876543210', 10)).toBe('ring [numb…');
  });
});

describe('safeUrl', () => {
  it('keeps the host and path, and names query keys without their values', () => {
    expect(safeUrl('https://app.duncit.test/pods/42?token=abc&ref=home&token=again#secret')).toBe('app.duncit.test/pods/42?token=…&ref=…');
  });

  it('drops user info', () => {
    expect(safeUrl('https://rahul:hunter2@app.duncit.test/')).toBe('app.duncit.test/');
  });

  it('keeps a port, which says which local application it is', () => {
    expect(safeUrl('http://localhost:5173/home')).toBe('localhost:5173/home');
  });

  it('hides contacts, numbers and long opaque parts in the path', () => {
    expect(safeUrl('https://app.duncit.test/u/9876543210/rahul@duncit.com')).toBe('app.duncit.test/u/[number]/[contact]');
    expect(safeUrl(`https://app.duncit.test/reset/${'k'.repeat(41)}`)).toBe('app.duncit.test/reset/…');
    expect(safeUrl(`https://app.duncit.test/reset/${'k'.repeat(40)}`)).toBe(`app.duncit.test/reset/${'k'.repeat(40)}`);
  });

  it('hides a contact the address spells in percent codes', () => {
    expect(safeUrl('https://app.duncit.test/u/rahul%40duncit.com/edit')).toBe('app.duncit.test/u/[contact]/edit');
    expect(safeUrl('https://app.duncit.test/u/98765%2043210')).toBe('app.duncit.test/u/[number]');
  });

  it('keeps a path part whose percent codes do not decode', () => {
    expect(safeUrl('https://app.duncit.test/search/%E0%A4%A')).toBe('app.duncit.test/search/%E0%A4%A');
  });

  it('hides a contact used as a query key', () => {
    expect(safeUrl('https://app.duncit.test/?rahul@duncit.com=1')).toBe('app.duncit.test/?[contact]=…');
  });

  it('names at most ten query keys and stays within 300 characters', () => {
    const keys = Array.from({ length: 12 }, (_, index) => `k${index}=v`).join('&');
    expect(safeUrl(`https://app.duncit.test/?${keys}`).match(/=…/g)).toHaveLength(10);
    expect(safeUrl(`https://app.duncit.test/${'abc/'.repeat(200)}`)).toHaveLength(300);
  });

  it('keeps only the scheme of an address that is not the web', () => {
    expect(safeUrl('data:text/html,<p>rahul@duncit.com</p>')).toBe('data:…');
    expect(safeUrl('about:blank')).toBe('about:…');
  });

  it('answers nothing for what is not an address', () => {
    expect(safeUrl('not an address')).toBe('');
  });
});
