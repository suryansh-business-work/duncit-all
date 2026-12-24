/**
 * An answer's text, read as plain text with a little markdown: what becomes a
 * paragraph, a list, bold or code, and what stays exactly as written.
 */
import { describe, expect, it } from 'vitest';
import { blocksOf, bulletText, headingText, inlineOf, numberedText } from '../src/learning-ask/answerBlocks';

const text = (value: string) => ({ kind: 'text', text: value });
const bold = (value: string) => ({ kind: 'bold', text: value });
const code = (value: string) => ({ kind: 'code', text: value });

describe('inlineOf', () => {
  it('keeps plain text as one run', () => {
    expect(inlineOf('Press Call to dial.')).toEqual([text('Press Call to dial.')]);
  });

  it('cuts bold and code runs out of the text around them, in order', () => {
    expect(inlineOf('Press **Call** then `Save` to finish')).toEqual([text('Press '), bold('Call'), text(' then '), code('Save'), text(' to finish')]);
  });

  it('starts with a run when the text does, and ends with one', () => {
    expect(inlineOf('**Call**')).toEqual([bold('Call')]);
    expect(inlineOf('`a` and `b`')).toEqual([code('a'), text(' and '), code('b')]);
  });

  it('reads the earlier marker first when both appear', () => {
    expect(inlineOf('`x` then **y**')).toEqual([code('x'), text(' then '), bold('y')]);
    expect(inlineOf('**y** then `x`')).toEqual([bold('y'), text(' then '), code('x')]);
  });

  it('shows a marker that never closes, or closes on nothing, as the text it is', () => {
    expect(inlineOf('2 ** 3 is eight')).toEqual([text('2 ** 3 is eight')]);
    expect(inlineOf('a `b')).toEqual([text('a `b')]);
    expect(inlineOf('nothing **** here')).toEqual([text('nothing **** here')]);
  });

  it('is empty for no text', () => {
    expect(inlineOf('')).toEqual([]);
  });

  it('leaves markup and links as the text they are', () => {
    const hostile = '<img src=x onerror=alert(1)> [open](javascript:alert(1))';
    expect(inlineOf(hostile)).toEqual([text(hostile)]);
  });
});

describe('bulletText', () => {
  it.each([
    ['- one', 'one'],
    ['* two', 'two'],
    ['• three', 'three'],
  ])('takes the text after the marker of "%s"', (line, expected) => {
    expect(bulletText(line)).toBe(expected);
  });

  it.each(['-one', '**bold** text', '', 'plain', '-'])('is not a bullet: "%s"', (line) => {
    expect(bulletText(line)).toBeNull();
  });
});

describe('numberedText', () => {
  it('reads the number and the text of "1." and "2)" lines', () => {
    expect(numberedText('1. Open the lead')).toEqual({ n: 1, text: 'Open the lead' });
    expect(numberedText('12) Save it')).toEqual({ n: 12, text: 'Save it' });
  });

  it.each(['2026. A year', '1.5 litres', 'one. two', '1 two', '', '7'])('is not a numbered line: "%s"', (line) => {
    expect(numberedText(line)).toBeNull();
  });
});

describe('headingText', () => {
  it('reads the words after one to six hashes', () => {
    expect(headingText('# Title')).toBe('Title');
    expect(headingText('###### Small')).toBe('Small');
  });

  it.each(['####### seven', '#1 priority', '#', 'no hash', ''])('is not a heading: "%s"', (line) => {
    expect(headingText(line)).toBeNull();
  });
});

describe('blocksOf', () => {
  it('makes a paragraph of the lines up to a blank line, keeping the line breaks', () => {
    expect(blocksOf('First line\nsecond line\n\nNext paragraph')).toEqual([
      { kind: 'p', inline: [text('First line\nsecond line')] },
      { kind: 'p', inline: [text('Next paragraph')] },
    ]);
  });

  it('makes one list of bullets that follow each other, even across a blank line', () => {
    expect(blocksOf('- one\n- two\n\n* three')).toEqual([{ kind: 'ul', items: [[text('one')], [text('two')], [text('three')]] }]);
  });

  it('numbers a list from its first number and keeps bold inside an item', () => {
    expect(blocksOf('3. **Open** the lead\n4. Save')).toEqual([{ kind: 'ol', start: 3, items: [[bold('Open'), text(' the lead')], [text('Save')]] }]);
  });

  it('starts a new list when the kind changes or a paragraph comes between', () => {
    expect(blocksOf('- a\n1. b\nText\n- c')).toEqual([
      { kind: 'ul', items: [[text('a')]] },
      { kind: 'ol', start: 1, items: [[text('b')]] },
      { kind: 'p', inline: [text('Text')] },
      { kind: 'ul', items: [[text('c')]] },
    ]);
  });

  it('shows a heading as a bold line of its own and ends the paragraph before it', () => {
    expect(blocksOf('Intro\n## Steps\nDo it')).toEqual([
      { kind: 'p', inline: [text('Intro')] },
      { kind: 'p', inline: [bold('Steps')] },
      { kind: 'p', inline: [text('Do it')] },
    ]);
  });

  it('is empty for an empty answer or blank lines only', () => {
    expect(blocksOf('')).toEqual([]);
    expect(blocksOf('\n  \n')).toEqual([]);
  });
});
