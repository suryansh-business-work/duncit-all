import { tokenizeHtml } from '../htmlTokens';
import { imageSource, isRichTextLink, openableHref, sanitizeHtml } from '../sanitizeHtml';

/** Cleaning rich text: what the portal's editor writes goes through as it is, what could run does not. */

describe('sanitizeHtml', () => {
  it("returns the portal editor's own output byte for byte", () => {
    const body =
      '<h2>Plan</h2><p>Hi <strong>Asha</strong>, <em>see</em> <u>this</u> <s>not that</s> &amp; &lt;b&gt;&nbsp;<br></p>' +
      '<ul><li><p>One</p></li></ul><ol start="3"><li><p>Two</p></li></ol><blockquote><p>Quote</p></blockquote>' +
      '<p><a target="_blank" rel="noreferrer" href="https://duncit.com/a?b=1&amp;c=2">Link</a></p>' +
      '<img src="https://ik.imagekit.io/x/p.png" alt="Turf"><hr>' +
      '<table style="min-width: 75px"><colgroup><col style="min-width: 25px"></colgroup><tbody><tr>' +
      '<th colspan="1" rowspan="2" colwidth="120"><p>A</p></th><td><p>B</p></td></tr></tbody></table>' +
      '<p><span data-type="mention" class="rich-text-mention" data-id="u1" data-label="Asha">@Asha</span></p>' +
      '<pre><code>x</code></pre>';
    expect(sanitizeHtml(body)).toBe(body);
    expect(sanitizeHtml(sanitizeHtml(body))).toBe(body);
  });

  it('drops scripts and other code with everything inside them', () => {
    expect(
      sanitizeHtml(
        '<p>a</p><script>alert("<p>x</p>")</script><STYLE>p{}</STYLE><iframe src="https://x"></iframe>' +
          '<svg><script>1</script></svg><object><p>o</p></object><p>b</p>',
      ),
    ).toBe('<p>a</p><p>b</p>');
    expect(sanitizeHtml('<p>a</p><script>never closed <p>b</p>')).toBe('<p>a</p>');
    expect(sanitizeHtml('a<!-- <script>x</script> -->b<!doctype html><?xml ?>c')).toBe('abc');
  });

  it('drops handlers and unknown attributes, whatever the quoting or case', () => {
    expect(
      sanitizeHtml(
        '<p ONCLICK="a()" onmouseover=\'b()\' onload=c() id=x contenteditable>t</p>' +
          '<img src="https://x/y.png" onerror="alert(1)">' +
          '<b/onclick=alert(1)>z</b>',
      ),
    ).toBe('<p>t</p><img src="https://x/y.png"><b>z</b>');
    expect(sanitizeHtml('<p title="a > b < c">t</p>')).toBe('<p title="a &gt; b &lt; c">t</p>');
    expect(sanitizeHtml('<p title=\'say "hi"\'>t</p>')).toBe('<p title="say &quot;hi&quot;">t</p>');
  });

  it('drops an address that would run code, however it is spelled', () => {
    const unsafe = [
      'javascript:alert(1)',
      ' JavaScript:alert(1)',
      'java&#10;script:alert(1)',
      'java\tscript:alert(1)',
      '&#106;avascript:alert(1)',
      '&#x6A&#x61vascript:alert(1)',
      'javascript&colon;alert(1)',
      'vbscript:x',
      'data:text/html,x',
    ];
    unsafe.forEach((href) => {
      expect(sanitizeHtml(`<a href="${href}">t</a>`)).toBe('<a>t</a>');
    });
    expect(sanitizeHtml('<a href="mailto:a@b.co">m</a><a href="/x:y">r</a>')).toBe(
      '<a href="mailto:a@b.co">m</a><a href="/x:y">r</a>',
    );
  });

  it('drops a picture it may not load and a style that could load or cover', () => {
    expect(sanitizeHtml('a<img src="data:image/png;base64,xx"><img alt="none">b')).toBe('ab');
    expect(sanitizeHtml('<p style="color: red">r</p>')).toBe('<p style="color: red">r</p>');
    [
      'background:URL(https://x)',
      'width: expression(1)',
      'position:fixed',
      'background:u\\72l(x)',
      'background:u/**/rl(x)',
    ].forEach((style) => {
      expect(sanitizeHtml(`<p style="${style}">r</p>`)).toBe('<p>r</p>');
    });
  });

  it('keeps the words of tags it does not know, and reads broken HTML without running past it', () => {
    expect(sanitizeHtml('<font color="red">one</font> <custom-x>two</custom-x></br></hr>')).toBe(
      'one two',
    );
    expect(sanitizeHtml('2 < 3 and <3')).toBe('2 &lt; 3 and &lt;3');
    expect(sanitizeHtml('a<p title="never closed')).toBe('a');
    expect(sanitizeHtml('a<p =x ="y">b')).toBe('a<p>b');
    expect(sanitizeHtml('a</p')).toBe('a</p>');
    expect(sanitizeHtml(null)).toBe('');
    expect(sanitizeHtml(undefined)).toBe('');
  });
});

describe('tokenizeHtml', () => {
  it('reads names and attributes as a browser does', () => {
    expect(tokenizeHtml('<IMG SRC = https://x ALT>')).toEqual([
      {
        type: 'open',
        name: 'img',
        attrs: [
          ['src', 'https://x'],
          ['alt', ''],
        ],
      },
    ]);
    expect(tokenizeHtml('')).toEqual([]);
  });
});

describe('links', () => {
  it('takes a complete http, https, mailto or tel address only', () => {
    ['https://duncit.com', 'HTTP://x.co/a', 'mailto:a@b.co', 'tel:+911234', ' https://x '].forEach(
      (url) => expect(isRichTextLink(url)).toBe(true),
    );
    [
      '',
      'duncit.com',
      'https://',
      'https:///x',
      'https:x',
      'mailto:',
      'ftp://x',
      'javascript:alert(1)',
      'https://a b',
    ].forEach((url) => expect(isRichTextLink(url)).toBe(false));
  });

  it('opens what it may follow, with entities read and spaces written as %20', () => {
    expect(openableHref('https://x.co/?a=1&amp;b=2')).toBe('https://x.co/?a=1&b=2');
    expect(openableHref('https://x.co/a b')).toBe('https://x.co/a%20b');
    expect(openableHref('sms:1')).toBeNull();
    expect(openableHref('www.x.co')).toBeNull();
    expect(openableHref(undefined)).toBeNull();
  });

  it('loads a picture from http and https only', () => {
    expect(imageSource('https://x/a.png')).toBe('https://x/a.png');
    expect(imageSource('data:image/png;base64,x')).toBeNull();
    expect(imageSource('a.png')).toBeNull();
    expect(imageSource(undefined)).toBeNull();
  });
});
