// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Bag } from '../../src/experience/bag';
import { moment, serverClock } from '../../src/experience/clock';
import { contrast, onColor, readableShade } from '../../src/experience/color';
import { el, svg } from '../../src/experience/el';
import { placeOf, planFor, type PlanInput } from '../../src/experience/plan';
import { isExperiencePreview, previewToken } from '../../src/experience/preview-flag';
import { interruptionWait, isSpent, recordConversion, recordDismissal, recordInterruption, recordView } from '../../src/experience/rules';
import { safeColor, safeMedia, safeUrl } from '../../src/experience/safe';
import { memoryStore, readStored, webStore } from '../../src/experience/store';
import { armTrigger, scrolledPercent } from '../../src/experience/triggers';
import { choice, flag, sections, text, texts } from '../../src/experience/values';
import { pickVariant, variantMemory } from '../../src/experience/variant';
import { HOUR, NOW, closeBrowser, iso, item, openBrowser } from './helpers';

beforeEach(openBrowser);
afterEach(closeBrowser);

describe('addresses and colours', () => {
  it.each(['https://duncit.com/a?b=1#c', '/contact', '/', '#pricing', 'mailto:hi@duncit.com', 'tel:+919876543210', ' https://mweb.duncit.com '])('opens %s', (link) => {
    expect(safeUrl(link)).toBe(link.trim());
  });

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'data:text/html,<script>1</script>',
    'vbscript:x',
    'http://duncit.com',
    '//evil.example',
    String.raw`/\evil.example`,
    'https://user:pass@duncit.com',
    'https://duncit.com/a b',
    'java\nscript:alert(1)',
    'blob:https://duncit.com/1',
    'duncit.com',
    '',
    null,
    undefined,
    42,
    ['https://duncit.com'],
  ])('refuses %j', (link) => {
    expect(safeUrl(link)).toBeNull();
  });

  it('takes pictures and videos from https only', () => {
    expect(safeMedia(' https://ik.imagekit.io/a.png ')).toBe('https://ik.imagekit.io/a.png');
    for (const bad of ['/local.png', 'http://a.example/b.png', 'data:image/png;base64,AA', 'https://a b', 'nonsense', null, 7]) expect(safeMedia(bad)).toBeNull();
  });

  it('takes #RRGGBB and nothing else as a colour', () => {
    expect(safeColor('#F82C2E')).toBe('#F82C2E');
    for (const bad of ['#FFF', 'red', '#F82C2E;}body{display:none', 'F82C2E', '#GGGGGG', null, 0]) expect(safeColor(bad)).toBeNull();
  });

  it('writes black or white on a colour, whichever reads better', () => {
    expect(onColor('#FFFFFF')).toBe('#000000');
    expect(onColor('#16131A')).toBe('#FFFFFF');
    expect(onColor('#FFD166')).toBe('#000000');
  });

  it('finds the nearest shade that reads as body text, and leaves one that already does alone', () => {
    expect(readableShade('#C4262A', '#FAF6F0')).toBe('#C4262A');
    const onCream = readableShade('#FFD166', '#FAF6F0');
    expect(contrast(onCream, '#FAF6F0')).toBeGreaterThanOrEqual(4.5);
    const onDark = readableShade('#2B1A6B', '#15131A');
    expect(contrast(onDark, '#15131A')).toBeGreaterThanOrEqual(4.5);
    // Against mid grey nothing short of black reads.
    expect(readableShade('#FFFFFF', '#777777')).toBe('#000000');
  });
});

describe('values', () => {
  it('reads what is there and forgives what is not', () => {
    const values = { heading: ' Hi ', sticky: true, colors: ['#FFFFFF', 3], theme: 'DARK', sections: [{ heading: 'A', body: 'B', image_url: '' }, null, 'x'] } as never;
    expect(text(values, 'heading')).toBe('Hi');
    expect(text(values, 'body')).toBe('');
    expect(flag(values, 'sticky')).toBe(true);
    expect(flag(values, 'heading')).toBe(false);
    expect(texts(values, 'colors')).toEqual(['#FFFFFF']);
    expect(texts(values, 'heading')).toEqual([]);
    expect(choice(values, 'theme', ['SITE', 'DARK'])).toBe('DARK');
    expect(choice(values, 'align', ['LEFT', 'RIGHT'])).toBe('LEFT');
    expect(sections(values)).toEqual([{ heading: 'A', body: 'B', image_url: '' }]);
    expect(sections({})).toEqual([]);
  });

  it('builds elements from text, never from markup', () => {
    const node = el('p', { class: 'a', title: null, hidden: false, 'data-on': true, width: 3 }, '<b>not bold</b>', null, el('i'));
    expect(node.outerHTML).toBe('<p class="a" data-on="" width="3">&lt;b&gt;not bold&lt;/b&gt;<i></i></p>');
    expect(svg('0 0 24 24', { d: 'M0 0z', fill: 'red' }).getAttribute('aria-hidden')).toBe('true');
  });
});

describe('the clock', () => {
  it('keeps the visitor clock when the answer may only be cached', () => {
    const clock = serverClock(iso(-50_000), () => NOW);
    expect(clock()).toBe(NOW);
  });

  it('follows the server when the visitor clock is wrong, either way', () => {
    expect(serverClock(iso(3 * HOUR), () => NOW)()).toBe(NOW + 3 * HOUR);
    expect(serverClock(iso(-3 * HOUR), () => NOW)()).toBe(NOW - 3 * HOUR);
  });

  it('keeps the visitor clock when the server sent no time it can read', () => {
    expect(serverClock('soon')()).toBe(NOW);
  });

  it('reads a moment, or none', () => {
    expect(moment(iso(5))).toBe(NOW + 5);
    for (const none of [null, undefined, '', 'tomorrow']) expect(moment(none)).toBeNull();
  });
});

describe('the bag', () => {
  it('undoes the last thing first, once', () => {
    const bag = new Bag();
    const order: string[] = [];
    bag.add(() => order.push('first'));
    bag.add(() => order.push('second'));
    bag.dispose();
    bag.dispose();
    expect(order).toEqual(['second', 'first']);
    expect(bag.disposed).toBe(true);
  });

  it('undoes at once what arrives after it was closed', () => {
    const bag = new Bag();
    bag.dispose();
    const late = vi.fn();
    bag.add(late);
    bag.after(1, late);
    bag.frame(late);
    vi.advanceTimersByTime(100);
    expect(late).toHaveBeenCalledTimes(1);
  });

  it('takes a wait longer than a timer in steps', () => {
    const bag = new Bag();
    const job = vi.fn();
    const month = 30 * 24 * HOUR;
    bag.after(month, job);
    vi.advanceTimersByTime(month - 1);
    expect(job).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(job).toHaveBeenCalledTimes(1);
  });

  it('does not wait for a moment that has passed, and drops a timer, a frame and a node when it closes', () => {
    const bag = new Bag();
    const job = vi.fn();
    bag.after(-5, job);
    vi.advanceTimersByTime(0);
    expect(job).toHaveBeenCalledTimes(1);

    bag.after(50, job);
    bag.frame(job);
    document.body.append(bag.node(el('i', { id: 'mine' })));
    bag.dispose();
    vi.advanceTimersByTime(1000);
    expect(job).toHaveBeenCalledTimes(1);
    expect(document.getElementById('mine')).toBeNull();
  });

  it('runs a frame that is still wanted', () => {
    const bag = new Bag();
    const job = vi.fn();
    bag.frame(job);
    vi.advanceTimersByTime(20);
    expect(job).toHaveBeenCalledTimes(1);
  });
});

describe('what the browser remembers', () => {
  it('keeps everything under wx: and forgets by prefix', () => {
    const { local, session } = webStore();
    local.set('variant:a', 'B');
    local.set('seen:a', '1');
    session.set('x', 'y');
    expect(localStorage.getItem('wx:variant:a')).toBe('B');
    expect(sessionStorage.getItem('wx:x')).toBe('y');
    localStorage.setItem('wx:variant:old', 'A');
    local.forget('variant:');
    expect(localStorage.getItem('wx:variant:old')).toBeNull();
    expect(local.get('variant:a')).toBeNull();
    expect(local.get('seen:a')).toBe('1');
  });

  it('stands in with memory when storage is blocked', () => {
    vi.stubGlobal('localStorage', undefined);
    const { local } = webStore();
    local.set('a', '1');
    expect(local.get('a')).toBe('1');
    local.forget('a');
    expect(local.get('a')).toBeNull();
  });

  it('reads stored JSON, and the fallback when it is damaged', () => {
    const { local } = memoryStore();
    expect(readStored(local, 'a', 3)).toBe(3);
    local.set('a', '{"count":2}');
    expect(readStored(local, 'a', {})).toEqual({ count: 2 });
    local.set('a', '{');
    expect(readStored(local, 'a', 7)).toBe(7);
  });

  it('forgets only what starts with the prefix in memory too', () => {
    const { local } = memoryStore();
    local.set('first:a', '1');
    local.set('seen:a', '1');
    local.forget('first:');
    expect([local.get('first:a'), local.get('seen:a')]).toEqual([null, '1']);
  });
});

describe('how often a visitor sees something', () => {
  it('shows an every-visit component again and again', () => {
    const store = memoryStore();
    const one = item();
    recordView(one, store, NOW);
    expect(isSpent(one, store, NOW)).toBe(false);
  });

  it('shows a once-per-session component once, and again in the next session', () => {
    const one = item({ frequency: 'ONCE_PER_SESSION' });
    const store = memoryStore();
    expect(isSpent(one, store, NOW)).toBe(false);
    recordView(one, store, NOW);
    expect(isSpent(one, store, NOW + HOUR)).toBe(true);
    expect(isSpent(one, { ...store, session: memoryStore().session }, NOW + HOUR)).toBe(false);
  });

  it('shows a once-per-period component again only when the period is over', () => {
    const one = item({ frequency: 'ONCE_PER_PERIOD', frequency_hours: 2 });
    const store = memoryStore();
    expect(isSpent(one, store, NOW)).toBe(false);
    recordView(one, store, NOW);
    expect(isSpent(one, store, NOW + 2 * HOUR - 1)).toBe(true);
    expect(isSpent(one, store, NOW + 2 * HOUR)).toBe(false);
  });

  it('stops at the most views one visitor gets', () => {
    const one = item({ max_views: 2 });
    const store = memoryStore();
    recordView(one, store, NOW);
    expect(isSpent(one, store, NOW)).toBe(false);
    recordView(one, store, NOW);
    expect(isSpent(one, store, NOW)).toBe(true);
  });

  it('stays away for as long as it was closed for', () => {
    const one = item({ dismiss_hours: 3 });
    const store = memoryStore();
    recordDismissal(one, store, NOW);
    expect(isSpent(one, store, NOW + 3 * HOUR - 1)).toBe(true);
    expect(isSpent(one, store, NOW + 3 * HOUR)).toBe(false);
  });

  it('stays away from somebody who did what it is for, only when it was asked to', () => {
    const store = memoryStore();
    const one = item({ suppress_after_conversion: true });
    recordConversion(one, store);
    expect(isSpent(one, store, NOW)).toBe(true);
    expect(isSpent(item({ suppress_after_conversion: false }), store, NOW)).toBe(false);
    expect(isSpent(item({ suppress_after_conversion: true, entity_id: 'another' }), store, NOW)).toBe(false);
  });

  it('keeps interruptions apart and counts them per session', () => {
    const store = memoryStore();
    const safeguards = { cooldown_seconds: 30, max_intrusive: 2 };
    expect(interruptionWait(safeguards, store, NOW)).toBe(0);
    recordInterruption(store, NOW);
    expect(interruptionWait(safeguards, store, NOW + 10_000)).toBe(20_000);
    expect(interruptionWait(safeguards, store, NOW + 40_000)).toBe(0);
    recordInterruption(store, NOW + 40_000);
    expect(interruptionWait(safeguards, store, NOW + HOUR)).toBeNull();
    expect(interruptionWait({ ...safeguards, max_intrusive: 0 }, memoryStore(), NOW)).toBeNull();
  });
});

describe('A/B variants', () => {
  const variants = [
    { key: 'A', weight: 70, values: { heading: 'Control' } },
    { key: 'B', weight: 30, values: { heading: 'Other' } },
  ];

  it('falls on a variant by its share', () => {
    expect(pickVariant(variants, 0).key).toBe('A');
    expect(pickVariant(variants, 0.69).key).toBe('A');
    expect(pickVariant(variants, 0.71).key).toBe('B');
    expect(pickVariant(variants, 1).key).toBe('A');
  });

  it('has none when no test runs', () => {
    expect(variantMemory(memoryStore().local, () => true, () => 0)(item())).toEqual({ values: { heading: 'Diwali offer' }, variant: null });
  });

  it('keeps one visitor on one variant for the whole campaign, and remembers it with consent', () => {
    const { local } = memoryStore();
    const numbers = [0.9, 0.1];
    const of = variantMemory(local, () => true, () => numbers.shift() ?? 0);
    expect(of(item({ variants })).variant).toBe('B');
    expect(of(item({ variants })).values).toEqual({ heading: 'Other' });
    expect(local.get('variant:campaign-1')).toBe('B');
    expect(variantMemory(local, () => true, () => 0)(item({ variants })).variant).toBe('B');
  });

  it('remembers nothing without consent', () => {
    const { local } = memoryStore();
    local.set('variant:campaign-1', 'B');
    const of = variantMemory(local, () => false, () => 0);
    expect(of(item({ variants })).variant).toBe('A');
    expect(local.get('variant:campaign-1')).toBe('B');
  });

  it('picks again when the remembered variant is no longer there', () => {
    const { local } = memoryStore();
    local.set('variant:campaign-1', 'C');
    expect(variantMemory(local, () => true, () => 0)(item({ variants })).variant).toBe('A');
  });
});

describe('who wins a place', () => {
  const input = (items: PlanInput['items'], over: Partial<PlanInput> = {}): PlanInput => ({
    items,
    device: 'DESKTOP',
    finePointer: true,
    slots: new Set(['TOP_BAR', 'HERO', 'INLINE_PRIMARY', 'POPUP', 'FLOATING', 'OVERLAY']),
    now: NOW,
    kept: new Set(),
    closedPlaces: new Set(),
    ended: new Set(),
    failed: new Set(),
    isSpent: () => false,
    ...over,
  });
  const ids = (items: readonly { component_id: string }[]) => items.map((one) => one.component_id);
  const bar = (over = {}) => item({ placement: 'TOP_BAR', group: 'TOP_BAR', ...over });

  it('gives each place to the first the visitor can see, and says so to the rest', () => {
    const [first, second] = [bar(), bar()];
    const plan = planFor(input([first, second]));
    expect(ids(plan.winners)).toEqual([first.component_id]);
    expect(plan.hidden).toEqual([{ component_id: second.component_id, reason: 'GROUP' }]);
  });

  it('passes over the ones this visitor cannot see', () => {
    const [phones, closed, shown] = [bar({ devices: ['MOBILE'] }), bar(), bar()];
    const plan = planFor(input([phones, closed, shown], { isSpent: (one) => one.component_id === closed.component_id }));
    expect(ids(plan.winners)).toEqual([shown.component_id]);
    expect(plan.hidden).toEqual([
      { component_id: phones.component_id, reason: 'DEVICE' },
      { component_id: closed.component_id, reason: 'DISMISSED' },
    ]);
  });

  it('shows components without a group beside each other', () => {
    const both = [item(), item()];
    expect(planFor(input(both)).winners).toHaveLength(2);
    expect(placeOf(both[0])).not.toBe(placeOf(both[1]));
  });

  it('draws one landing page at most', () => {
    const pages = [item({ placement: 'PAGE', layer: 'PAGE' }), item({ placement: 'PAGE', layer: 'PAGE' })];
    expect(planFor(input(pages, { slots: new Set(['PAGE']) })).winners).toHaveLength(1);
  });

  it('says which are over, without a slot, without their countdown or broken', () => {
    const [over, noSlot, counted, broken, still] = [item({ ends_at: iso(0) }), item({ placement: 'FOOTER' }), item(), item(), item({ ends_at: iso(1) })];
    const plan = planFor(input([over, noSlot, counted, broken, still], { ended: new Set([counted.component_id]), failed: new Set([broken.component_id]) }));
    expect(plan.hidden.map(({ reason }) => reason)).toEqual(['ENDED', 'NO_SLOT', 'ENDED', 'ERROR']);
    expect(ids(plan.winners)).toEqual([still.component_id]);
  });

  it('keeps exit intent to a desktop with a mouse', () => {
    const exit = item({ trigger: 'EXIT_INTENT', placement: 'POPUP', group: 'BLOCKING' });
    expect(planFor(input([exit])).winners).toHaveLength(1);
    expect(planFor(input([exit], { finePointer: false })).hidden[0].reason).toBe('DEVICE');
    expect(planFor(input([exit], { device: 'TABLET' })).hidden[0].reason).toBe('DEVICE');
  });

  it('lets nothing take a place something was closed in', () => {
    const next = bar();
    expect(planFor(input([next], { closedPlaces: new Set(['TOP_BAR']) })).hidden[0].reason).toBe('DISMISSED');
  });

  it('keeps what is on the page although it has been seen often enough', () => {
    const shown = bar();
    const plan = planFor(input([shown], { kept: new Set([shown.component_id]), isSpent: () => true }));
    expect(plan.winners).toHaveLength(1);
  });

  it('lets a whole theme win over a plain accent, and keeps the accent without one', () => {
    const accent = item({ group: 'ACCENT', placement: 'OVERLAY', layer: 'THEME' });
    const theme = item({ group: 'THEME', placement: 'OVERLAY', layer: 'THEME' });
    const plan = planFor(input([accent, theme]));
    expect(ids(plan.winners)).toEqual([theme.component_id]);
    expect(plan.hidden).toEqual([{ component_id: accent.component_id, reason: 'GROUP' }]);
    expect(planFor(input([accent])).winners).toHaveLength(1);
  });
});

describe('triggers', () => {
  const scrollTo = (y: number, height = 3000) => {
    Object.defineProperty(document.documentElement, 'scrollHeight', { value: height, configurable: true });
    Object.defineProperty(globalThis, 'scrollY', { value: y, configurable: true, writable: true });
    globalThis.dispatchEvent(new Event('scroll'));
  };
  afterEach(() => scrollTo(0, 0));

  it('fires at once, and only once', () => {
    const fired = vi.fn();
    const armed = armTrigger(item(), fired);
    armed.fire();
    expect(fired).toHaveBeenCalledTimes(1);
  });

  it('fires after its delay, unless it was let go of', () => {
    const fired = vi.fn();
    armTrigger(item({ trigger: 'DELAY', delay_seconds: 5 }), fired);
    const dropped = armTrigger(item({ trigger: 'DELAY', delay_seconds: 5 }), fired);
    dropped.dispose();
    vi.advanceTimersByTime(4999);
    expect(fired).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fired).toHaveBeenCalledTimes(1);
  });

  it('fires once so much of the page was scrolled, and stops listening', () => {
    const fired = vi.fn();
    const removed = vi.spyOn(globalThis, 'removeEventListener');
    scrollTo(0, 2768);
    armTrigger(item({ trigger: 'SCROLL', scroll_percent: 50 }), fired);
    scrollTo(900, 2768);
    expect(fired).not.toHaveBeenCalled();
    scrollTo(1000, 2768);
    scrollTo(1500, 2768);
    expect(fired).toHaveBeenCalledTimes(1);
    expect(removed).toHaveBeenCalledWith('scroll', expect.any(Function), expect.anything());
  });

  it('counts a page with nothing to scroll as scrolled', () => {
    scrollTo(0, 100);
    expect(scrolledPercent()).toBe(100);
    const fired = vi.fn();
    armTrigger(item({ trigger: 'SCROLL', scroll_percent: 80 }), fired);
    expect(fired).toHaveBeenCalledTimes(1);
  });

  it('fires when the pointer leaves through the top of the window, and no other way', () => {
    const fired = vi.fn();
    armTrigger(item({ trigger: 'EXIT_INTENT' }), fired);
    const leave = (init: MouseEventInit) => document.dispatchEvent(new MouseEvent('mouseout', init));
    leave({ clientY: 300 });
    leave({ clientY: -1, relatedTarget: document.body });
    expect(fired).not.toHaveBeenCalled();
    leave({ clientY: -1 });
    leave({ clientY: -1 });
    expect(fired).toHaveBeenCalledTimes(1);
  });
});

describe('previews', () => {
  it('are told by the token in the address', () => {
    expect(isExperiencePreview('?a=1')).toBe(false);
    expect(isExperiencePreview('?wx_preview=')).toBe(false);
    expect(isExperiencePreview('?wx_preview=tok')).toBe(true);
    expect(previewToken('?wx_preview=tok')).toBe('tok');
    expect(isExperiencePreview()).toBe(false);
    expect(previewToken()).toBeNull();
  });
});
