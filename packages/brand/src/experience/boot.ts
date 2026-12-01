import { fetchConfig, fetchPreview, type ExperienceSettings } from './api';
import { Bag } from './bag';
import { showLanding } from './landing-shell';
import { previewToken } from './preview-flag';
import { startSession } from './session';
import { SETTINGS_ID } from './settings-id';
import type { Disposer, WxConfig, WxPreviewConfig } from './types';

/**
 * Starts the renderer on a page. This is all a page loads by itself; the engine
 * and everything it draws come only when the server has something to show.
 */

/** Where the inline script leaves the answer it asked for before this code was loaded. */
interface EarlyAnswer {
  duncitExperience?: Promise<WxConfig>;
}

function readSettings(): ExperienceSettings | null {
  const raw = document.getElementById(SETTINGS_ID)?.dataset.settings;
  return raw ? (JSON.parse(raw) as ExperienceSettings) : null;
}

/** The answer that is already on its way, the first time; afterwards a page asks anew. */
function takeEarly(): Promise<WxConfig> | undefined {
  const holder = globalThis as EarlyAnswer;
  const early = holder.duncitExperience;
  delete holder.duncitExperience;
  return early;
}

/** Shows a draft, or says that the link to it no longer works. */
async function openPreview(settings: ExperienceSettings, answer: Promise<WxPreviewConfig>, bag: Bag): Promise<void> {
  const { keepOutOfSearch, ribbon, startPreview } = await import('./preview');
  if (bag.disposed) return;
  keepOutOfSearch(bag);
  try {
    const config = await answer;
    bag.add(startPreview(settings, config));
  } catch (error) {
    console.warn('website experience preview was not opened', error);
    ribbon(settings.copy.previewExpired, bag);
    showLanding('missing');
  }
}

function start(settings: ExperienceSettings): Disposer {
  const path = globalThis.location.pathname;
  const token = previewToken();
  const early = takeEarly();
  if (token === null) {
    const loadDrawer = async () => (await import('./page')).openPage(settings, path);
    return startSession({ settings, path, first: early ?? fetchConfig(settings, path), loadDrawer });
  }
  const bag = new Bag();
  openPreview(settings, (early as Promise<WxPreviewConfig> | undefined) ?? fetchPreview(settings, token, path), bag);
  return () => bag.dispose();
}

/** Starts with the page, stops as it is left, and starts over when the browser brings it back as it was. */
export function bootExperience(): Disposer {
  const settings = readSettings();
  if (!settings) return () => undefined;
  const bag = new Bag();
  let stop = start(settings);
  bag.on(globalThis, 'pagehide', () => stop());
  bag.on<PageTransitionEvent>(globalThis, 'pageshow', (event) => {
    if (event.persisted) stop = start(settings);
  });
  bag.add(() => stop());
  return () => bag.dispose();
}
