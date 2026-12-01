import { htmlToText, normalizedRichHtml, textToRichHtml } from '../htmlText';
import { parseRichText, type RichBlock } from '../richTextBlocks';

/** A stored body as blocks to draw, and the words it carries. */

const para = (...runs: object[]) => ({ kind: 'paragraph', runs });
const words = (block: RichBlock | undefined) =>
  block && 'runs' in block ? block.runs.map((run) => run.text).join('') : undefined;

describe('parseRichText', () => {
  it('reads marks, links and mentions, nested in any order', () => {
    expect(
      parseRichText(
        '<p>Hi <b>bold <i>both</i></b> <u>u</u><s>s</s><code>c</code> ' +
          '<a href="https://x.co">a <em>link</em></a><a href="javascript:x">not one</a>' +
          '<span data-type="mention" data-id="u1">@Asha</span></p>',
      ),
    ).toEqual([
      para(
        { text: 'Hi ' },
        { text: 'bold ', bold: true },
        { text: 'both', bold: true, italic: true },
        { text: ' ' },
        { text: 'u', underline: true },
        { text: 's', strike: true },
        { text: 'c', code: true },
        { text: ' ' },
        { text: 'a ', href: 'https://x.co' },
        { text: 'link', italic: true, href: 'https://x.co' },
        { text: 'not one' },
        { text: '@Asha', mention: true },
      ),
    ]);
  });

  it('reads headings, quotes, code, rules and pictures', () => {
    expect(
      parseRichText(
        '<h2>Plan <b>B</b><br>now</h2><blockquote><p>Said</p></blockquote><pre><code>a\n  b<br>c</code></pre><hr>' +
          '<p>before<img src="https://x/a.png" alt="T &amp; C">after</p><img src="data:x">',
      ),
    ).toEqual([
      {
        kind: 'heading',
        level: 2,
        runs: [{ text: 'Plan ' }, { text: 'B', bold: true }, { text: '\n' }, { text: 'now' }],
      },
      { kind: 'quote', blocks: [para({ text: 'Said' })] },
      { kind: 'code', text: 'a\n  b\nc' },
      { kind: 'rule' },
      para({ text: 'before' }),
      { kind: 'image', src: 'https://x/a.png', alt: 'T & C' },
      para({ text: 'after' }),
    ]);
  });

  it('reads lists inside lists and where a numbered one starts', () => {
    expect(
      parseRichText('<ol start="3"><li>One<ul><li><p>Inner</p></li></ul></li><li>Two</ol>'),
    ).toEqual([
      {
        kind: 'list',
        ordered: true,
        start: 3,
        items: [
          [
            para({ text: 'One' }),
            { kind: 'list', ordered: false, start: 1, items: [[para({ text: 'Inner' })]] },
          ],
          [para({ text: 'Two' })],
        ],
      },
    ]);
  });

  it('reads tables, keeping columns in line under a cell that runs over several rows', () => {
    const [table] = parseRichText(
      '<table><thead><tr><th rowspan="3">A</th><th colspan="2">B</th></tr></thead>' +
        '<tbody><tr><td>1</td><td>2</td></tr><tr><td>3</td></tr></tbody><tr><td>x</td><td rowspan="0">y</td></tr></table>',
    );
    if (table?.kind !== 'table') throw new Error('no table');
    expect(
      table.rows.map((row) =>
        row.map((cell) => [cell.header, cell.colSpan, words(cell.blocks[0]) ?? '']),
      ),
    ).toEqual([
      [
        [true, 1, 'A'],
        [true, 2, 'B'],
      ],
      [
        [false, 1, ''],
        [false, 1, '1'],
        [false, 1, '2'],
      ],
      [
        [false, 1, ''],
        [false, 1, '3'],
      ],
      [
        [false, 1, 'x'],
        [false, 1, 'y'],
      ],
    ]);
  });

  it('lays white space out as a browser does, keeps blank lines and non-breaking spaces', () => {
    const nbsp = String.fromCharCode(160);
    expect(
      parseRichText(' <p> a \n  b <b> c</b> </p>\n<p></p><p><br></p><p>x&nbsp;y</p> '),
    ).toEqual([
      para({ text: 'a b ' }, { text: 'c', bold: true }),
      para(),
      para(),
      para({ text: `x${nbsp}y` }),
    ]);
  });

  it('reads plain text, unknown tags and unclosed or stray ones', () => {
    expect(parseRichText('just words')).toEqual([para({ text: 'just words' })]);
    expect(parseRichText('<p>one<p>two</div><custom>three</custom>')).toEqual([
      para({ text: 'one' }),
      para({ text: 'two' }, { text: 'three' }),
    ]);
    expect(parseRichText('<constructor>safe &constructor; &unknown;</constructor>')).toEqual([
      para({ text: 'safe &constructor; &unknown;' }),
    ]);
    expect(parseRichText('a<wbr>b')).toEqual([para({ text: 'a' }, { text: 'b' })]);
    expect(parseRichText(null)).toEqual([]);
    expect(parseRichText('<script>x</script>')).toEqual([]);
  });
});

describe('htmlToText', () => {
  it('reads the words: blocks as lines, list items as dashes, entities decoded once', () => {
    expect(
      htmlToText(
        '<p>Hi &amp; <b>there</b></p><ul><li>One</li><li>Two</li></ul><p>&#39;x&#x27;&nbsp;y<br/>z</p>',
      ),
    ).toBe("Hi & there\n- One\n- Two\n\n'x' y\nz");
    expect(htmlToText('&amp;lt;b&amp;gt; &hellip;')).toBe('&lt;b&gt; …');
    expect(htmlToText('<p>&#99999999;ok</p>')).toBe('ok');
    expect(htmlToText(null)).toBe('');
  });
});

describe('rich bodies from text and back to nothing', () => {
  it('writes text as escaped paragraphs, and no text as no body', () => {
    expect(textToRichHtml(' a <b> & "c"\r\nd ')).toBe(
      '<p>a &lt;b&gt; &amp; &quot;c&quot;</p><p>d</p>',
    );
    expect(textToRichHtml('  ')).toBe('');
    expect(textToRichHtml(null)).toBe('');
  });

  it('treats a body without words, pictures, tables or rules as empty', () => {
    expect(normalizedRichHtml('<p></p>')).toBe('');
    expect(normalizedRichHtml('<p>&nbsp;<br></p>')).toBe('');
    expect(normalizedRichHtml('<p>a</p>')).toBe('<p>a</p>');
    expect(normalizedRichHtml('<img src="https://x/a.png">')).toBe('<img src="https://x/a.png">');
    expect(normalizedRichHtml('<table></table>')).toBe('<table></table>');
  });
});
