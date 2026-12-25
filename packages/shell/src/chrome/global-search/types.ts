/** `Search` finds by the words typed; `ai` takes a question in plain words. */
export type SearchMode = 'search' | 'ai';

/** One record the server found (GlobalSearchHit). */
export interface SearchHit {
  id: string;
  provider: string;
  portal: string;
  title: string;
  subtitle?: string | null;
  path: string;
  url: string;
}

/** The hits of one kind of record in one console (GlobalSearchGroup). */
export interface SearchGroup {
  provider: string;
  portal: string;
  portal_name: string;
  entity_key: string;
  entity_label: string;
  total: number;
  hits: SearchHit[];
}

/** How completely the server could search (shared by the plain and the AI result). */
export interface SearchCoverage {
  searched: number;
  skipped: number;
  failed: number;
}

export interface GlobalSearchData extends SearchCoverage {
  text: string;
  groups: SearchGroup[];
}

export interface GlobalSearchAiData extends SearchCoverage {
  question: string;
  interpreted: string[];
  summary?: string | null;
  groups: SearchGroup[];
}

/** A page of a console: where a sidebar entry or a deep link goes. */
export interface PageOption {
  kind: 'page';
  id: string;
  label: string;
  /** The menu path above it (`Leads › Settings`). */
  section?: string;
  path: string;
  /** Console key; null for the console the person is in. */
  portal: string | null;
  portalName?: string;
  /** Extra words the page is found by, never shown. */
  keywords?: string[];
  /** Full address, set for a page of another console. */
  url?: string;
}

/** A record, as a row of the results list. */
export interface RecordOption {
  kind: 'record';
  id: string;
  title: string;
  subtitle?: string | null;
  path: string;
  /** Console key; null for a row of the console the person is in. */
  portal: string | null;
  url: string;
  /** Set on a console's own rows that are drawn with a picture (null: no picture yet). */
  thumbnailUrl?: string | null;
  /** A short figure at the end of the row, e.g. a video's length. */
  meta?: string;
}

export type ResultOption = PageOption | RecordOption;

/** A page of another console, as the generated manifest lists it. */
export interface ManifestPage {
  portal: string;
  path: string;
  label: string;
  labelKey?: string;
  section?: string;
  keywords?: string[];
}
