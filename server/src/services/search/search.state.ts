import { SEARCH_SETTINGS_ID, SearchIndexModel, SearchSettingsModel, type SearchMode } from './search.model';
import { searchConfigured } from './search.config';

/**
 * What every process needs to know to route a search, kept in memory and
 * re-read every few seconds so one admin change or one finished build reaches
 * all of them without a restart.
 */
let mode: SearchMode = 'MONGO';
let synonyms: readonly (readonly string[])[] = [];
let ready: ReadonlySet<string> = new Set();

export async function refreshSearchState(): Promise<void> {
  if (!searchConfigured()) return;
  const [settings, live] = await Promise.all([
    SearchSettingsModel.findById(SEARCH_SETTINGS_ID).select('mode synonyms').lean(),
    SearchIndexModel.find({ live: { $ne: null } }).select('_id').lean(),
  ]);
  mode = settings?.mode ?? 'OPENSEARCH';
  synonyms = settings?.synonyms ?? [];
  ready = new Set(live.map((row) => row._id));
}

/**
 * Whether OpenSearch answers this entity's searches. False on a stack without
 * one, after an admin switched back to MongoDB, and until its first build ends:
 * an index that is half full would hide records.
 */
export const answersSearch = (entity: string): boolean => mode === 'OPENSEARCH' && ready.has(entity);

export const searchMode = (): SearchMode => mode;
export const searchSynonyms = () => synonyms;

export function resetSearchState(): void {
  mode = 'MONGO';
  synonyms = [];
  ready = new Set();
}
