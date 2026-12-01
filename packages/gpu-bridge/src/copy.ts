import { FALLBACK } from './generated/copy.js';
import { list, messageOf, record, text, type Log } from './util.js';

/**
 * What the bridge says, server first: the texts the Localization console holds,
 * over the ones this build came with, which are used when Duncit cannot be
 * asked. Both are keyed as `packages/i18n/src/bundles/gpu-bridge.ts` is.
 */

export type CopyKey = keyof typeof FALLBACK;

const PREFIX = 'gpuBridge.';
const ASK_MS = 5000;
const QUERY = 'query GpuBridgeCopy($locale: String!) { publicTranslations(locale: $locale) { key value } }';

let spoken: Readonly<Record<string, string>> = FALLBACK;

/** One text, with its `{name}` places filled in. */
export function t(key: CopyKey, values: Readonly<Record<string, string | number>> = {}): string {
  const words = spoken[key] ?? FALLBACK[key];
  return words.replaceAll(/\{(\w+)\}/g, (place, name: string) => String(values[name] ?? place));
}

/** Ask the server for its texts once, as the bridge starts. Not being able to is said and is never a reason to stop. */
export async function loadCopy(server: string, locale: string, log: Log): Promise<void> {
  try {
    const response = await fetch(`${server}/graphql`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: QUERY, variables: { locale } }),
      signal: AbortSignal.timeout(ASK_MS),
    });
    if (!response.ok) throw new Error(t('gpuBridge.error.answered', { host: new URL(server).host, status: response.status }));
    const entries = list(record(record(await response.json()).data).publicTranslations).map(record);
    const own = entries.filter((entry) => text(entry.key).startsWith(PREFIX) && text(entry.value) !== '');
    spoken = { ...FALLBACK, ...Object.fromEntries(own.map((entry) => [text(entry.key), text(entry.value)])) };
  } catch (error) {
    log(t('gpuBridge.log.copy', { reason: messageOf(error) }));
  }
}

/** The language of this computer, as the Localization console names it (`en-IN`). */
export const localeOf = (env: NodeJS.ProcessEnv): string => text(env.DUNCIT_LOCALE) || new Intl.DateTimeFormat().resolvedOptions().locale;
