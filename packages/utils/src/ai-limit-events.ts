import { aiLimitInResponse, type AiLimitNotice } from './ai-limits';

/**
 * How a web app hears that an AI limit stopped something, from wherever the AI
 * call was: the transport raises a window event, and the one host mounted near
 * the root shows the dialog. mWeb and every portal share it; the native apps
 * use their own store, because there is no window.
 */

const EVENT = 'duncit:ai-limit';

/** Tell the app a limit was met. Does nothing for null, or outside a browser. */
export function raiseAiLimit(notice: AiLimitNotice | null): void {
  if (!notice || globalThis.window === undefined) return;
  globalThis.window.dispatchEvent(new CustomEvent<AiLimitNotice>(EVENT, { detail: notice }));
}

/** Listen for a met limit; returns the way to stop. */
export function listenForAiLimit(listener: (notice: AiLimitNotice) => void): () => void {
  const handler = (event: Event) => listener((event as CustomEvent<AiLimitNotice>).detail);
  globalThis.window.addEventListener(EVENT, handler);
  return () => globalThis.window.removeEventListener(EVENT, handler);
}

interface Observer<R> {
  next: (result: R) => void;
  error: (error: unknown) => void;
  complete: () => void;
}

/**
 * An observer that passes everything on and raises the event for a response a
 * limit stopped — what an Apollo link subscribes with, typed structurally so
 * this package needs no Apollo.
 */
export const aiLimitObserver = <R>(observer: Observer<R>): Observer<R> => ({
  next: (result) => {
    raiseAiLimit(aiLimitInResponse(result));
    observer.next(result);
  },
  error: (error) => observer.error(error),
  complete: () => observer.complete(),
});
