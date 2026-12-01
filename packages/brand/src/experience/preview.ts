import { silentTracker } from './analytics';
import type { ExperienceSettings } from './api';
import { Bag } from './bag';
import { ExperienceEngine, pageSlots } from './engine';
import { el } from './el';
import { hasLanding, showLanding } from './landing-shell';
import type { EngineState } from './live';
import { memoryStore } from './store';
import { installStyle } from './style';
import type { Disposer, WxConfig, WxPreviewConfig } from './types';

/**
 * Drafts on the real page, for staff. Nothing is counted, sent or remembered,
 * the page stays out of search engines, and the console that framed it can
 * send it unsaved work and press its triggers.
 */

type SimulatedEvent = 'TRIGGER' | 'SCROLL' | 'EXIT_INTENT' | 'DISMISS' | 'COUNTDOWN_END' | 'RESET';

/** What the console may ask. Anything else is ignored. */
type ConsoleMessage =
  | { type: 'config'; config: WxConfig }
  | { type: 'mode'; mode: 'ENABLED' | 'ORIGINAL' }
  | { type: 'theme'; theme: 'light' | 'dark' }
  | { type: 'simulate'; event: SimulatedEvent; component_id?: string }
  | { type: 'highlight'; component_id: string };

const CONSOLE = 'duncit-wx-portal';
const PAGE = 'duncit-wx-site';

function isFromConsole(data: unknown): data is ConsoleMessage {
  return typeof data === 'object' && data !== null && 'source' in data && data.source === CONSOLE && 'type' in data;
}

/** The small label at the top that says what this page is. */
export function ribbon(words: string, bag: Bag): void {
  bag.add(installStyle());
  document.body.append(bag.node(el('p', { class: 'wx-ribbon', role: 'status' }, words)));
}

/** Keeps a draft out of search engines, whatever the server's own header says. */
export function keepOutOfSearch(bag: Bag): void {
  document.head.append(bag.node(el('meta', { name: 'robots', content: 'noindex,nofollow', 'data-wx-preview': true })));
}

class PreviewSession {
  private readonly bag = new Bag();
  private readonly settings: ExperienceSettings;
  private readonly origin: string;
  private config: WxConfig;
  private engine: ExperienceEngine | null = null;
  private highlighted: HTMLElement | null = null;

  constructor(settings: ExperienceSettings, config: WxPreviewConfig) {
    this.settings = settings;
    this.config = config;
    this.origin = config.portal_origin;
    ribbon(settings.copy.previewLabel, this.bag);
    this.bag.on<MessageEvent<unknown>>(globalThis, 'message', (event) => this.hear(event));
    this.tell({ type: 'ready', site: settings.site, path: globalThis.location.pathname, slots: pageSlots() });
    this.draw();
  }

  readonly dispose: Disposer = () => {
    this.erase();
    this.bag.dispose();
  };

  /** Only to the console that framed this page, and only at its own address. */
  private tell(message: Readonly<Record<string, unknown>>): void {
    if (globalThis.parent === globalThis.window) return;
    globalThis.parent.postMessage({ source: PAGE, ...message }, this.origin);
  }

  private hear(event: MessageEvent<unknown>): void {
    if (event.origin !== this.origin || event.source !== globalThis.parent || !isFromConsole(event.data)) return;
    const message = event.data;
    if (message.type === 'config') this.redraw(message.config);
    else if (message.type === 'mode') this.show(message.mode === 'ENABLED');
    else if (message.type === 'theme') document.documentElement.dataset.theme = message.theme === 'dark' ? 'dark' : 'light';
    else if (message.type === 'simulate') this.simulate(message.event, message.component_id);
    else if (message.type === 'highlight') this.highlight(message.component_id);
  }

  private redraw(config: WxConfig): void {
    this.config = config;
    this.draw();
  }

  private show(enabled: boolean): void {
    if (enabled) {
      this.draw();
      return;
    }
    this.erase();
    this.report({ rendered: [], hidden: [], errors: [] });
  }

  /** From scratch each time: what was closed, waited for or counted before is forgotten. */
  private draw(): void {
    this.erase();
    this.engine = new ExperienceEngine({
      settings: this.settings,
      path: globalThis.location.pathname,
      store: memoryStore(),
      tracker: silentTracker,
      preview: true,
      onState: (state) => this.report(state),
    });
    this.engine.apply(this.config);
  }

  private erase(): void {
    this.unmark();
    this.engine?.dispose();
    this.engine = null;
  }

  private report(state: EngineState): void {
    if (hasLanding()) showLanding(state.rendered.some(({ placement }) => placement === 'PAGE') ? 'ready' : 'missing');
    this.tell({ type: 'state', ...state });
  }

  private simulate(event: SimulatedEvent, componentId: string | undefined): void {
    const { engine } = this;
    if (event === 'RESET') this.draw();
    else if (event === 'DISMISS') engine?.dismiss(componentId);
    else if (event === 'COUNTDOWN_END') engine?.endCountdowns(componentId);
    else if (event === 'TRIGGER') engine?.fire(null, componentId);
    else if (event === 'SCROLL' || event === 'EXIT_INTENT') engine?.fire(event, componentId);
  }

  private unmark(): void {
    if (this.highlighted) delete this.highlighted.dataset.wxHighlight;
    this.highlighted = null;
  }

  private highlight(componentId: string): void {
    this.unmark();
    const element = this.engine?.elementOf(componentId) ?? null;
    this.highlighted = element;
    if (!element) return;
    element.dataset.wxHighlight = '';
    element.scrollIntoView({ block: 'center' });
  }
}

/** Starts a preview; the returned function takes everything off the page again. */
export const startPreview = (settings: ExperienceSettings, config: WxPreviewConfig): Disposer => new PreviewSession(settings, config).dispose;
