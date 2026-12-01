// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { GUARD_BINDING, GUARD_FLAG, PERSONAL_FIELDS, SENSITIVE_FIELDS, guardSource, installGuard } from '../../src/browser/pageGuard.ts';
import { MARK, SELECTORS, guard, isMasked, observed, show } from '../helpers/guard.ts';

const BLUR = '{filter:blur(7px) !important;-webkit-text-security:disc !important;}';

/** The stylesheet of a page that cannot take a constructed one. */
const styleOf = (): string => document.querySelector('style')?.textContent ?? '';

describe('the stylesheet', () => {
  it('is adopted by the page, beside the sheets it has', () => {
    const own = new CSSStyleSheet();
    Object.defineProperty(document, 'adoptedStyleSheets', { value: [own], writable: true, configurable: true });
    const replaced = vi.spyOn(CSSStyleSheet.prototype, 'replaceSync');
    guard();
    expect(document.adoptedStyleSheets).toHaveLength(2);
    expect(document.adoptedStyleSheets[0]).toBe(own);
    expect(replaced).toHaveBeenCalledExactlyOnceWith(`${SENSITIVE_FIELDS},[${MARK}],${PERSONAL_FIELDS}${BLUR}`);
    expect(styleOf()).toBe('');
  });

  it('is a style element where a page cannot adopt one', () => {
    guard();
    expect(styleOf()).toBe(`${SENSITIVE_FIELDS},[${MARK}],${PERSONAL_FIELDS}${BLUR}`);
  });

  it('is a style element where a sheet cannot be made', () => {
    vi.stubGlobal('CSSStyleSheet', undefined);
    guard();
    expect(styleOf()).toContain(SENSITIVE_FIELDS);
  });

  it('hides what an application asks to hide, too', () => {
    guard({ selectors: ['.salary', '[data-private] td'], maskPersonalText: false });
    expect(styleOf()).toBe(`${SENSITIVE_FIELDS},[${MARK}],.salary,[data-private] td${BLUR}`);
  });

  it('leaves contact fields readable when personal text is not to be hidden', () => {
    guard({ maskPersonalText: false });
    expect(styleOf()).not.toContain('type="email"');
    expect(styleOf()).toContain('type="password"');
  });

  it.each(['..broken', 'a[href', 'a:not(b', 'a[title="x', 'a /* x', 'a{}b', 'a,', ''])('leaves out a selector that is not whole (%j), and loses no other for it', (broken) => {
    const { reports } = guard({ selectors: ['.before', broken, '.after'], maskPersonalText: false });
    expect(styleOf()).toBe(`${SENSITIVE_FIELDS},[${MARK}],.before,.after${BLUR}`);
    show('<button>Join</button>').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(reports()).toHaveLength(1);
  });
});

describe('the flag', () => {
  it('says the guard is running, and no page can take it back', () => {
    const { flag } = guard();
    expect(Reflect.get(globalThis, flag)).toBe(true);
    expect(Reflect.set(globalThis, flag, false)).toBe(false);
    expect(Reflect.deleteProperty(globalThis, flag)).toBe(false);
  });

  it('keeps a second guard from being installed', () => {
    const { flag, sent } = guard();
    installGuard({ maskPersonalText: true, selectors: [], binding: 'another' }, SELECTORS, flag);
    expect(document.querySelectorAll('style')).toHaveLength(1);
    show('<button>Join</button>').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(sent).toHaveLength(1);
  });

  it('is not given by a guard that could not be installed', () => {
    vi.spyOn(document, 'documentElement', 'get').mockReturnValue(null as unknown as HTMLElement);
    const install = (): void => installGuard({ maskPersonalText: true, selectors: [], binding: 'b' }, SELECTORS, 'guard-that-failed');
    expect(install).toThrow(TypeError);
    expect(Reflect.get(globalThis, 'guard-that-failed')).toBeUndefined();
  });
});

describe('personal text', () => {
  it.each([
    ['an email', 'Write to rahul.k@duncit.com'],
    ['a UPI id', 'rahul@okhdfc'],
    ['a phone number', '+91 98765 43210'],
    ['a phone number with dashes', '98765-43210'],
    ['an account number', '123456789012'],
    ['an IFSC code', 'IFSC HDFC0001234'],
    ['a PAN', 'PAN ABCDE1234F'],
  ])('is hidden when the page already shows %s', (_what, words) => {
    const element = show(`<p>${words}</p>`);
    guard();
    expect(isMasked(element)).toBe(true);
  });

  it.each(['Pod 42 costs 499', '12 Dec 2026, 18:30', 'HDFC1001234', 'ABCD1234F', 'mail us @ noon'])('is not %j', (words) => {
    const element = show(`<p>${words}</p>`);
    guard();
    expect(isMasked(element)).toBe(false);
  });

  it('is hidden on the element that holds it, not on everything around it', () => {
    const card = show('<div><h2>Host</h2><span>rahul@duncit.com</span></div>');
    guard();
    expect(isMasked(card)).toBe(false);
    expect(isMasked(card.querySelector('h2'))).toBe(false);
    expect(isMasked(card.querySelector('span'))).toBe(true);
  });

  it('is hidden in what is added later, however deep', async () => {
    guard();
    const section = document.createElement('section');
    section.innerHTML = '<div><b>98765 43210</b><i>Delhi</i></div>';
    document.body.append(section);
    await observed();
    expect(isMasked(section.querySelector('b'))).toBe(true);
    expect(isMasked(section.querySelector('i'))).toBe(false);
  });

  it('is hidden in words added to an element, and in words that change', async () => {
    const element = show('<p>Hello</p>');
    guard();
    element.append(' rahul@duncit.com');
    await observed();
    expect(isMasked(element)).toBe(true);
    const other = show('<p>Hello</p>');
    const words = other.firstChild as Text;
    words.data = 'rahul@duncit.com';
    await observed();
    expect(isMasked(other)).toBe(true);
  });

  it('is shown again once it is gone', async () => {
    const element = show('<p>rahul@duncit.com</p>');
    guard();
    expect(isMasked(element)).toBe(true);
    (element.firstChild as Text).data = 'Signed out';
    await observed();
    expect(isMasked(element)).toBe(false);
    element.textContent = 'rahul@duncit.com';
    await observed();
    expect(isMasked(element)).toBe(true);
    element.textContent = 'Signed out';
    await observed();
    expect(isMasked(element)).toBe(false);
  });

  it('stays hidden while another part of the element still holds some', async () => {
    const element = show('<p>rahul@duncit.com<br>98765 43210</p>');
    guard();
    (element.lastChild as Text).data = 'no number';
    await observed();
    expect(isMasked(element)).toBe(true);
  });

  it('is not looked for in scripts and styles', async () => {
    const script = show('<script type="application/json">"rahul@duncit.com"</script>');
    const style = document.createElement('style');
    guard();
    style.textContent = '/* rahul@duncit.com */';
    document.body.append(style);
    await observed();
    expect(isMasked(script)).toBe(false);
    expect(isMasked(style)).toBe(false);
  });

  it('that came and went before it was looked at is no trouble', async () => {
    guard();
    const words = document.createTextNode('rahul@duncit.com');
    document.body.append(words);
    words.remove();
    await observed();
    expect(isMasked(document.body)).toBe(false);
  });

  it('is left alone when it is not to be hidden', async () => {
    const element = show('<p>rahul@duncit.com</p>');
    guard({ maskPersonalText: false });
    element.append(' 98765 43210');
    await observed();
    expect(isMasked(element)).toBe(false);
  });
});

describe('guardSource', () => {
  it('is a script that installs the guard by itself, once', () => {
    const source = guardSource({ maskPersonalText: true, selectors: ['.salary'], binding: GUARD_BINDING });
    const run = (): unknown => new Function(source)() as unknown;
    const element = show('<p>rahul@duncit.com</p>');
    const sent: string[] = [];
    vi.stubGlobal(GUARD_BINDING, (payload: string) => sent.push(payload));
    run();
    run();
    expect(Reflect.get(globalThis, GUARD_FLAG)).toBe(true);
    expect(isMasked(element)).toBe(true);
    expect(document.querySelectorAll('style')).toHaveLength(1);
    expect(styleOf()).toContain('.salary');
    show('<button>Join</button>').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(sent).toHaveLength(1);
  });

  it('carries a selector as data, whatever is in it', () => {
    const source = guardSource({ maskPersonalText: false, selectors: ['");alert(1);("'], binding: 'b' });
    expect(source).toContain(JSON.stringify('");alert(1);("'));
  });
});
