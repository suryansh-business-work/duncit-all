/**
 * What the console and the website in its preview frame say to each other. A
 * message counts only when it comes from the website the frame was opened on
 * and from that frame itself; everything sent names the website's origin.
 */

const FROM_SITE = 'duncit-wx-site';
const FROM_PORTAL = 'duncit-wx-portal';

export type PreviewMode = 'ENABLED' | 'ORIGINAL';
export type PreviewTheme = 'light' | 'dark';

export const SIMULATIONS = ['TRIGGER', 'SCROLL', 'EXIT_INTENT', 'DISMISS', 'COUNTDOWN_END', 'RESET'] as const;
export type Simulation = (typeof SIMULATIONS)[number];

export interface RenderedItem {
  component_id: string;
  type: string;
  placement: string;
}

export interface HiddenItem {
  component_id: string;
  reason: string;
}

export interface FailedItem {
  component_id: string;
  message: string;
}

/** What the page drew, what it left out and why, and what broke. */
export interface FrameState {
  rendered: RenderedItem[];
  hidden: HiddenItem[];
  errors: FailedItem[];
}

export type SiteMessage = { type: 'ready' } | ({ type: 'state' } & FrameState);

export type PortalMessage =
  | { type: 'config'; config: unknown }
  | { type: 'mode'; mode: PreviewMode }
  | { type: 'theme'; theme: PreviewTheme }
  | { type: 'simulate'; event: Simulation; component_id?: string }
  | { type: 'highlight'; component_id: string };

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** The entries that are what they should be: text in every one of `keys`. */
function entriesOf<T>(value: unknown, keys: readonly (keyof T & string)[]): T[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is T => isObject(entry) && keys.every((key) => typeof entry[key] === 'string'));
}

/** What the website said, or null when it was not the website, not this frame, or nothing we know. */
export function readSiteMessage(event: Pick<MessageEvent, 'origin' | 'source' | 'data'>, origin: string, frame: Window | null | undefined): SiteMessage | null {
  if (!frame || event.origin !== origin || event.source !== frame) return null;
  const data: unknown = event.data;
  if (!isObject(data) || data.source !== FROM_SITE) return null;
  if (data.type === 'ready') return { type: 'ready' };
  if (data.type !== 'state') return null;
  return {
    type: 'state',
    rendered: entriesOf<RenderedItem>(data.rendered, ['component_id', 'type', 'placement']),
    hidden: entriesOf<HiddenItem>(data.hidden, ['component_id', 'reason']),
    errors: entriesOf<FailedItem>(data.errors, ['component_id', 'message']),
  };
}

export function sendToSite(frame: Window | null | undefined, origin: string, message: PortalMessage): void {
  frame?.postMessage({ source: FROM_PORTAL, ...message }, origin);
}
