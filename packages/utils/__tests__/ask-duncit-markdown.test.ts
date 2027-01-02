/**
 * Answers are rendered from this parse on both apps, so it must never let
 * HTML or a non-web link through, and must keep lists and emphasis intact.
 */
import { describe, expect, it } from 'vitest';
import { appPathOf, markdownToPlainText, parseAnswerMarkdown, parseInline } from '../src/ask-duncit-markdown';

describe('parseInline', () => {
  it('reads bold, italic, code and a safe link in order', () => {
    expect(parseInline('Tap **Join**, then *wait* for `OTP` — [help](https://duncit.com/help).')).toEqual([
      { text: 'Tap ' },
      { text: 'Join', bold: true },
      { text: ', then ' },
      { text: 'wait', italic: true },
      { text: ' for ' },
      { text: 'OTP', code: true },
      { text: ' — ' },
      { text: 'help', href: 'https://duncit.com/help' },
      { text: '.' },
    ]);
  });

  it('keeps a javascript: or relative link as literal text', () => {
    expect(parseInline('[x](javascript:alert(1))')).toEqual([{ text: '[x](javascript:alert(1)' }, { text: ')' }]);
    expect(parseInline('[x](/pods)')).toEqual([{ text: '[x](/pods)' }]);
  });

  it('leaves underscores inside a word alone: ids and emails are not italics', () => {
    expect(parseInline('Write to john_doe_99@x.in about pod_booking_id')).toEqual([{ text: 'Write to john_doe_99@x.in about pod_booking_id' }]);
    expect(parseInline('a_b_ and foo_bar_')).toEqual([{ text: 'a_b_ and foo_bar_' }]);
    expect(parseInline('snake_case and _really_ so')).toEqual([{ text: 'snake_case and ' }, { text: 'really', italic: true }, { text: ' so' }]);
    expect(parseInline('_now_')).toEqual([{ text: 'now', italic: true }]);
  });

  it('leaves HTML as text — nothing is ever rendered as markup', () => {
    expect(parseInline('<img src=x onerror=alert(1)>')).toEqual([{ text: '<img src=x onerror=alert(1)>' }]);
  });
});

describe('appPathOf', () => {
  const hosts = ['mweb.duncit.com'];

  it('gives the path of the app’s own pages, query and all', () => {
    expect(appPathOf('https://mweb.duncit.com/club/a/pod/b?x=1#y', hosts)).toBe('/club/a/pod/b?x=1#y');
    expect(appPathOf('HTTPS://MWEB.duncit.com', hosts)).toBe('/');
    expect(appPathOf('https://mweb.duncit.com?tab=1', hosts)).toBe('/?tab=1');
  });

  it('is null for any other site, one that only looks alike included', () => {
    expect(appPathOf('https://duncit.com/faq', hosts)).toBeNull();
    expect(appPathOf('https://mweb.duncit.com.evil.io/x', hosts)).toBeNull();
    expect(appPathOf('https://evil.io/mweb.duncit.com', hosts)).toBeNull();
    expect(appPathOf('mailto:hi@duncit.com', hosts)).toBeNull();
    expect(appPathOf('https://mweb.duncit.com@evil.io/x', hosts)).toBeNull();
    expect(appPathOf('https://mweb.duncit.com/a b', hosts)).toBeNull();
  });
});

describe('parseAnswerMarkdown', () => {
  it('groups bullets and numbered items, and joins wrapped paragraph lines', () => {
    const blocks = parseAnswerMarkdown('## Your pods\nYou have two\npods this week.\n\n- Yoga\n- Chess\n\n1. Open the pod\n2. Tap Leave');
    expect(blocks.map((b) => b.type)).toEqual(['heading', 'paragraph', 'bullets', 'numbered']);
    expect(blocks[1]).toEqual({ type: 'paragraph', spans: [{ text: 'You have two pods this week.' }] });
    expect(blocks[2]).toMatchObject({ items: [[{ text: 'Yoga' }], [{ text: 'Chess' }]] });
    expect(blocks[3]).toMatchObject({ start: 1, items: [[{ text: 'Open the pod' }], [{ text: 'Tap Leave' }]] });
  });

  it('handles empty input and CRLF', () => {
    expect(parseAnswerMarkdown('')).toEqual([]);
    expect(parseAnswerMarkdown('a\r\n\r\nb').map((b) => b.type)).toEqual(['paragraph', 'paragraph']);
  });

  it('gives plain text for read-aloud', () => {
    expect(markdownToPlainText('**Hi** [there](https://x.test)\n\n- one\n- two')).toBe('Hi there\n\none\ntwo');
  });

  it('treats a missing answer as empty', () => {
    expect(parseAnswerMarkdown(null)).toEqual([]);
    expect(markdownToPlainText(undefined)).toBe('');
  });
});
