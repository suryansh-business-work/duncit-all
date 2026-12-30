/**
 * The public catalogue, held in memory.
 *
 * Building one reads every translation row (tens of thousands), and every app,
 * portal and website asks for it as it opens. So a language is built once and
 * served from memory until something writes to the store. A write made outside
 * this process (a script against the database) is picked up within a minute.
 */
import { logs } from '../../../observability/log';
import { catalogueVersion } from './catalogueVersion';
import { localizationService } from './localization.service';

export interface CatalogueEntry {
  key: string;
  value: string;
}

interface Catalogue {
  all: CatalogueEntry[];
  /** Entries by the first part of their key (`mweb`, `shell`, …). */
  byNamespace: Map<string, CatalogueEntry[]>;
}

interface Slot {
  version: number;
  loadedAt: number;
  value: Promise<Catalogue>;
  refreshing: boolean;
}

/** Past this age an answer is still served, and rebuilt behind it. */
const FRESH_MS = 60_000;
/** The query is public and takes any locale code, so the slots are bounded. */
const MAX_LOCALES = 16;

const slots = new Map<string, Slot>();

const namespaceOf = (key: string): string => key.split('.', 1)[0];

async function load(code: string): Promise<Catalogue> {
  const all = await localizationService.publicTranslations(code);
  const byNamespace = new Map<string, CatalogueEntry[]>();
  for (const entry of all) {
    const namespace = namespaceOf(entry.key);
    const group = byNamespace.get(namespace);
    if (group) group.push(entry);
    else byNamespace.set(namespace, [entry]);
  }
  return { all, byNamespace };
}

function fill(code: string): Slot {
  const slot: Slot = { version: catalogueVersion(), loadedAt: Date.now(), value: load(code), refreshing: false };
  slots.delete(code);
  slots.set(code, slot);
  if (slots.size > MAX_LOCALES) slots.delete(slots.keys().next().value as string);
  // A failed build is not an answer: drop it so the next request tries again.
  slot.value.catch(() => {
    if (slots.get(code) === slot) slots.delete(code);
  });
  return slot;
}

/** Rebuilds behind the answer already being served; a failure keeps that answer. */
function refresh(code: string, slot: Slot): void {
  slot.refreshing = true;
  load(code)
    .then((catalogue) => {
      slot.value = Promise.resolve(catalogue);
      slot.loadedAt = Date.now();
    })
    .catch((error: unknown) => {
      logs.server.warn('localization', 'catalogueRefresh', {
        msg: 'kept the previous catalogue',
        locale: code,
        error: error instanceof Error ? error.message : String(error),
      });
    })
    .finally(() => {
      slot.refreshing = false;
    });
}

function catalogueFor(code: string): Promise<Catalogue> {
  const slot = slots.get(code);
  if (slot?.version !== catalogueVersion()) return fill(code).value;
  if (!slot.refreshing && Date.now() - slot.loadedAt >= FRESH_MS) refresh(code, slot);
  return slot.value;
}

/**
 * One locale's catalogue. With `namespaces`, only the keys under those first
 * segments; without (or with an empty list), everything — which is what every
 * app released before the argument asks for.
 */
export async function publicCatalogue(locale: string, namespaces?: readonly string[] | null): Promise<CatalogueEntry[]> {
  const catalogue = await catalogueFor(locale.trim());
  if (!namespaces?.length) return catalogue.all;
  return [...new Set(namespaces)].flatMap((namespace) => catalogue.byNamespace.get(namespace) ?? []);
}

/** For tests: forget every built catalogue. */
export function forgetCatalogues(): void {
  slots.clear();
}
