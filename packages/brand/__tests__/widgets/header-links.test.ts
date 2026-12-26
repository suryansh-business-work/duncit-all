// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '../../src/widgets/header-links';

const LINK_WIDTH = 100;
const MORE_WIDTH = 80;
const NAMES = ['How', 'List', 'Host', 'App', 'Apps'];

let room = 0;
let resize: () => void;

/** jsdom lays nothing out, so each box is as wide as what it holds. */
const size = (element: Element, name: 'offsetWidth' | 'clientWidth', read: () => number) =>
  Object.defineProperty(element, name, { configurable: true, get: read });

const find = <T extends HTMLElement>(name: string) => document.querySelector(`[data-header-links-${name}]`) as T;
const names = (name: 'row' | 'menu') => [...find(name).children].map((link) => link.textContent);
const press = (key: string) => find('toggle').dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));

function build(width: number) {
  room = width;
  document.body.innerHTML = `
    <div data-header-links>
      <div data-header-links-row>${NAMES.map((n) => `<a href="#${n}">${n}</a>`).join('')}</div>
      <div data-header-links-more hidden>
        <button data-header-links-toggle aria-expanded="false">More</button>
        <div data-header-links-menu hidden></div>
      </div>
    </div>
    <button id="elsewhere">Elsewhere</button>`;
  const root = document.querySelector('[data-header-links]') as HTMLElement;
  size(root, 'clientWidth', () => room);
  size(find('row'), 'offsetWidth', () => find('row').children.length * LINK_WIDTH);
  size(find('more'), 'offsetWidth', () => MORE_WIDTH);
  mount(root);
  resize();
  return root;
}

const widen = (width: number) => {
  room = width;
  resize();
};

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe() {}
    }
  );
  // jsdom has no FontFaceSet; the widget only listens to it.
  Object.defineProperty(document, 'fonts', { configurable: true, value: new EventTarget() });
});

describe('header-links mount', () => {
  it('leaves every link in the row, with no menu, when they all fit', () => {
    build(500);
    expect(names('row')).toEqual(NAMES);
    expect(find('more').hidden).toBe(true);
  });

  it('moves the links that do not fit, the More button counted, keeping their order', () => {
    build(499);
    expect(names('row')).toEqual(['How', 'List', 'Host', 'App']);
    expect(names('menu')).toEqual(['Apps']);
    expect(find('more').hidden).toBe(false);

    widen(285);
    expect(names('row')).toEqual(['How', 'List']);
    expect(names('menu')).toEqual(['Host', 'App', 'Apps']);
  });

  it('puts every link in the menu when not even one fits beside it', () => {
    build(90);
    expect(names('row')).toEqual([]);
    expect(names('menu')).toEqual(NAMES);
  });

  it('brings the links back as the header widens', () => {
    build(285);
    widen(800);
    expect(names('row')).toEqual(NAMES);
    expect(names('menu')).toEqual([]);
    expect(find('more').hidden).toBe(true);
  });

  it('measures again once the web font has arrived', () => {
    build(500);
    room = 285;
    document.fonts.dispatchEvent(new Event('loadingdone'));
    expect(names('menu')).toEqual(['Host', 'App', 'Apps']);
  });

  it('opens and closes the menu from its button, and says so', () => {
    build(285);
    find('toggle').click();
    expect(find('menu').hidden).toBe(false);
    expect(find('toggle').getAttribute('aria-expanded')).toBe('true');

    find('toggle').click();
    expect(find('menu').hidden).toBe(true);
    expect(find('toggle').getAttribute('aria-expanded')).toBe('false');
  });

  it('closes on a picked link, a click elsewhere and a new width', () => {
    build(285);
    find('toggle').click();
    find('menu').querySelector('a')?.click();
    expect(find('menu').hidden).toBe(true);

    find('toggle').click();
    document.getElementById('elsewhere')?.click();
    expect(find('menu').hidden).toBe(true);

    find('toggle').click();
    widen(300);
    expect(find('menu').hidden).toBe(true);
  });

  it('closes on Escape and hands the focus back to the button; other keys do nothing', () => {
    build(285);
    press('Escape');
    expect(document.activeElement).not.toBe(find('toggle'));

    find('toggle').click();
    press('Tab');
    expect(find('menu').hidden).toBe(false);
    press('Escape');
    expect(find('menu').hidden).toBe(true);
    expect(document.activeElement).toBe(find('toggle'));
  });

  it('closes when the focus leaves the menu, not while it moves within it', () => {
    build(285);
    find('toggle').click();
    const link = find('menu').querySelector('a') as HTMLAnchorElement;
    find('toggle').dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: link }));
    expect(find('menu').hidden).toBe(false);

    link.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: document.getElementById('elsewhere') }));
    expect(find('menu').hidden).toBe(true);
  });

  it('mounts only once per root', () => {
    const root = build(285);
    mount(root);
    find('toggle').click();
    expect(find('menu').hidden).toBe(false);
  });
});
