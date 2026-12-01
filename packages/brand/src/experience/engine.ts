import { onWebConsentChange } from '@duncit/utils';
import { mayCount, type Tracker } from './analytics';
import type { ExperienceSettings } from './api';
import { Bag } from './bag';
import { moment, serverClock } from './clock';
import { drawOf } from './components';
import { Live, stateOf, type EngineState } from './live';
import { placeOf, planFor, type Plan } from './plan';
import { interruptionWait, isSpent, recordConversion, recordDismissal, recordInterruption, recordView } from './rules';
import { whenSeen } from './seen';
import type { Stage } from './stage';
import type { WxStore } from './store';
import { installStyle } from './style';
import { isConsentOpen, watchSurroundings } from './surroundings';
import { armTrigger } from './triggers';
import type { Disposer, WxConfig, WxItem, WxPlacement, WxTrigger } from './types';
import { variantMemory, type VariantMemory } from './variant';
import { deviceOf, hasFinePointer, prefersReducedMotion, watchVisitor } from './visitor';

export interface EngineOptions {
  settings: ExperienceSettings;
  path: string;
  store: WxStore;
  tracker: Tracker;
  preview: boolean;
  onState: (state: EngineState) => void;
}

/** Places the renderer makes itself, on every page. */
const OWN_PLACES: readonly WxPlacement[] = ['FLOATING', 'POPUP', 'OVERLAY', 'STICKY_BOTTOM'];

/** The places this page has: the site's own slots and the ones the renderer makes itself. */
export function pageSlots(): WxPlacement[] {
  const marked = [...document.querySelectorAll<HTMLElement>('[data-wx-slot]')].map((node) => node.dataset.wxSlot as WxPlacement);
  return [...new Set([...marked, ...OWN_PLACES])];
}

/** A timer may fire a moment early; the end it was set for must have passed. */
const END_MARGIN_MS = 10;

const isHeroDecoration = (item: WxItem): boolean => item.placement === 'HERO' && item.layer === 'DECORATION';
const ownsHero = (item: WxItem): boolean => item.placement === 'HERO' && item.layer === 'FLOW';
const waitsForConsent = (item: WxItem): boolean => item.layer === 'FLOATING' || item.layer === 'BLOCKING';

/**
 * Brings a page in line with what one visitor is to see on it, and keeps it so
 * as components end, are closed, or the window changes. Everything it puts on
 * the page is gone once it is disposed of.
 */
export class ExperienceEngine {
  private readonly bag = new Bag();
  private readonly lives = new Map<string, Live>();
  /** Waiting for the privacy banner to be answered. */
  private readonly atDoor = new Set<Live>();
  private readonly closedPlaces = new Set<string>();
  private readonly ended = new Set<string>();
  private readonly errors = new Map<string, string>();
  private readonly viewed = new Set<string>();
  private readonly options: EngineOptions;
  private readonly variantOf: VariantMemory;
  private readonly refresh: () => void;
  private config: WxConfig | null = null;
  private plan: Plan = { winners: [], hidden: [] };
  private now: () => number = Date.now;
  private settling = false;

  constructor(options: EngineOptions) {
    this.options = options;
    // A preview always shows the first variant, so what staff see does not change on its own.
    this.variantOf = options.preview
      ? variantMemory(options.store.local, () => false, () => 0)
      : variantMemory(options.store.local, mayCount, Math.random);
    this.bag.add(installStyle());
    this.refresh = watchSurroundings(this.bag, () => this.openDoor());
    watchVisitor(this.bag, () => this.reconcile());
    this.bag.add(onWebConsentChange(({ analytics }) => this.forgetUnlessAllowed(analytics)));
  }

  /** Draws a configuration, keeping what is already on the page and unchanged. */
  apply(config: WxConfig): void {
    this.config = config;
    this.now = serverClock(config.server_time);
    this.reconcile();
  }

  /** Pulls a trigger by hand: of one component, or of every one that waits for this. */
  fire(trigger: WxTrigger | null, componentId?: string): void {
    for (const live of [...this.lives.values()]) {
      if (live.isNamed(componentId) && (trigger === null || live.item.trigger === trigger)) live.armed?.fire();
    }
  }

  /** Closes one component as the visitor would; the last one drawn that can be closed, when none is named. */
  dismiss(componentId?: string): void {
    const live = this.drawn(componentId).findLast(({ item }) => item.dismissible || item.layer === 'BLOCKING');
    if (live) this.close(live, this.variantOf(live.item).variant);
  }

  /** Runs countdowns out. */
  endCountdowns(componentId?: string): void {
    for (const { endings } of this.drawn(componentId)) for (const end of [...endings]) end();
  }

  elementOf(componentId: string): HTMLElement | null {
    return this.lives.get(componentId)?.root ?? null;
  }

  readonly dispose: Disposer = () => {
    for (const live of [...this.lives.values()].reverse()) this.drop(live);
    this.bag.dispose();
  };

  private drawn(componentId: string | undefined): Live[] {
    return [...this.lives.values()].filter((live) => live.phase === 'DRAWN' && live.isNamed(componentId));
  }

  /** Runs after the current work, unless the engine is gone by then. */
  private later(job: () => void): void {
    queueMicrotask(() => {
      if (!this.bag.disposed) job();
    });
  }

  private drop(live: Live): void {
    this.atDoor.delete(live);
    this.lives.delete(live.id);
    live.bag.dispose();
  }

  /** Lays the edges of the window out again and says what is drawn now, once per change. */
  private settle(): void {
    if (this.settling) return;
    this.settling = true;
    this.later(() => {
      this.settling = false;
      this.refresh();
      this.options.onState(stateOf(this.lives.values(), this.plan, this.errors));
    });
  }

  private seen(item: WxItem, variant: string | null): void {
    if (this.viewed.has(item.component_id)) return;
    this.viewed.add(item.component_id);
    recordView(item, this.options.store, this.now());
    this.options.tracker.track('IMPRESSION', item, variant);
  }

  private fail(live: Live, variant: string | null, error: unknown): void {
    const message = String(error);
    console.warn('website experience component was not drawn', { type: live.item.type, message });
    this.errors.set(live.id, message);
    this.options.tracker.track('RENDER_ERROR', live.item, variant, message);
    this.drop(live);
    this.later(() => this.reconcile());
  }

  private close(live: Live, variant: string | null): void {
    this.options.tracker.track('DISMISS', live.item, variant);
    recordDismissal(live.item, this.options.store, this.now());
    this.vacate(live);
  }

  /** Takes a component off for the rest of this page view; nothing takes its place. */
  private vacate(live: Live): void {
    this.closedPlaces.add(placeOf(live.item));
    this.drop(live);
    this.reconcile();
  }

  private press(live: Live, variant: string | null, href: string): void {
    this.options.tracker.track('CTA_CLICK', live.item, variant);
    if (live.item.goal === 'CTA_CLICK') recordConversion(live.item, this.options.store);
    // The part of the page it points at is behind the dialog.
    if (live.item.layer === 'BLOCKING' && href.startsWith('#')) this.vacate(live);
  }

  private end(live: Live): void {
    this.ended.add(live.id);
    this.later(() => this.reconcile());
  }

  private stageFor(live: Live): Stage {
    const { settings, path, preview, store, tracker } = this.options;
    const { item, bag, endings } = live;
    const { values, variant } = this.variantOf(item);
    const prefix = `wx-${item.component_id.replaceAll(/[^\w-]/g, '-')}`;
    return {
      item,
      values,
      variant,
      settings,
      path,
      preview,
      bag,
      endings,
      now: () => this.now(),
      device: deviceOf,
      id: (name) => `${prefix}-${name}`,
      press: (href) => this.press(live, variant, href),
      interact: () => tracker.track('INTERACTION', item, variant),
      close: () => this.close(live, variant),
      end: () => this.end(live),
      convert: () => recordConversion(item, store),
      fail: (error) => this.fail(live, variant, error),
    };
  }

  /** Counts presses inside a component, apart from closing it and from typing in its form. */
  private countPresses(live: Live, root: HTMLElement, variant: string | null): void {
    live.bag.on(root, 'click', (event) => {
      const target = event.target as Element;
      const besideIt = live.item.layer === 'BLOCKING' && target === root;
      if (!besideIt && !target.closest('.wx-close, form')) this.options.tracker.track('CLICK', live.item, variant);
    });
  }

  private draw(live: Live): void {
    const stage = this.stageFor(live);
    try {
      const drawing = drawOf(live.item);
      if (!drawing) throw new Error(live.item.type);
      live.root = drawing(stage);
    } catch (error) {
      this.fail(live, stage.variant, error);
      return;
    }
    live.phase = 'DRAWN';
    this.introduce(live, stage.variant);
    this.settle();
  }

  /** Marks what was drawn and starts counting it. */
  private introduce(live: Live, variant: string | null): void {
    const { item, root, bag } = live;
    if (root) {
      root.dataset.wxId = item.component_id;
      root.dataset.wxType = item.type;
      this.countPresses(live, root, variant);
    }
    if (root && item.layer === 'FLOW') whenSeen(root, bag, () => this.seen(item, variant));
    else this.seen(item, variant);
  }

  /** Lets a component in once nothing else has the visitor's attention. */
  private admit(live: Live, safeguards: WxConfig['safeguards']): void {
    if (!this.options.preview && waitsForConsent(live.item) && isConsentOpen()) {
      this.atDoor.add(live);
      return;
    }
    if (!live.item.intrusive) {
      this.draw(live);
      return;
    }
    const wait = interruptionWait(safeguards, this.options.store, this.now());
    if (wait === 0) {
      recordInterruption(this.options.store, this.now());
      this.draw(live);
      return;
    }
    live.phase = 'COOLDOWN';
    if (wait !== null) live.bag.after(wait, () => this.admit(live, safeguards));
    this.settle();
  }

  /** The privacy banner was answered: whatever waited for that goes on. */
  private openDoor(): void {
    if (!this.config || isConsentOpen()) return;
    for (const live of this.atDoor) {
      this.atDoor.delete(live);
      this.admit(live, this.config.safeguards);
    }
  }

  private arm(item: WxItem, signature: string, safeguards: WxConfig['safeguards']): void {
    const live = new Live(item, signature);
    this.lives.set(live.id, live);
    const end = moment(item.ends_at);
    if (end !== null) live.bag.after(end - this.now() + END_MARGIN_MS, () => this.reconcile());
    const armed = armTrigger(item, () => this.admit(live, safeguards));
    live.armed = armed;
    live.bag.add(armed.dispose);
  }

  /** Every occasion that could have shown on this page, whether or not it did. */
  private countEligible(items: readonly WxItem[]): void {
    const impossible = new Set(this.plan.hidden.filter(({ reason }) => reason === 'DEVICE' || reason === 'NO_SLOT').map(({ component_id }) => component_id));
    for (const item of items) {
      if (item.kind === 'OCCASION' && !impossible.has(item.component_id)) this.options.tracker.track('ELIGIBLE', item, null);
    }
  }

  private planNow(items: readonly WxItem[]): Plan {
    const { store } = this.options;
    return planFor({
      items,
      device: deviceOf(),
      finePointer: hasFinePointer(),
      slots: new Set(pageSlots()),
      now: this.now(),
      kept: new Set(this.lives.keys()),
      closedPlaces: this.closedPlaces,
      ended: this.ended,
      failed: new Set(this.errors.keys()),
      isSpent: (item) => isSpent(item, store, this.now()),
    });
  }

  private reconcile(): void {
    if (!this.config) return;
    const { items, safeguards } = this.config;
    this.plan = this.planNow(items);
    const hero = this.plan.winners.find(ownsHero)?.component_id ?? '';
    const signatureOf = (item: WxItem) => JSON.stringify([item, prefersReducedMotion(), isHeroDecoration(item) ? hero : '']);
    const wanted = new Map(this.plan.winners.map((item) => [item.component_id, signatureOf(item)]));
    for (const live of this.lives.values()) if (wanted.get(live.id) !== live.signature) this.drop(live);
    const missing = this.plan.winners.filter((item) => !this.lives.has(item.component_id));
    // What decorates the opening banner is drawn last, on whichever banner is there by then.
    for (const item of [...missing.filter((one) => !isHeroDecoration(one)), ...missing.filter(isHeroDecoration)]) {
      this.arm(item, signatureOf(item), safeguards);
    }
    this.countEligible(items);
    this.settle();
  }

  /** What was remembered under analytics consent goes when that is taken back. */
  private forgetUnlessAllowed(analytics: boolean): void {
    if (analytics) return;
    this.options.store.local.forget('variant:');
    this.options.store.local.forget('first:');
  }
}
