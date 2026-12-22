import type { CallerClient } from '@context';

/** The shortest text that is searched. One letter would match half the database. */
export const MIN_QUERY_CHARS = 2;
export const MAX_QUERY_CHARS = 120;

/** Results shown per kind of record, and the most a caller may ask for. */
export const DEFAULT_PER_GROUP = 5;
export const MAX_PER_GROUP = 10;

/** One kind of record is allowed this long before the search moves on without it. */
export const PROVIDER_TIMEOUT_MS = 4000;
/** How many kinds of record are read at the same time. */
export const SEARCH_CONCURRENCY = 8;

/**
 * Every read a search makes carries this label, so its fan-out is counted in
 * Rate limits → Systems on its own and never uses up the budget the console the
 * person is sitting in has for the rest of their clicks.
 */
export const GLOBAL_SEARCH_RATE_LIMIT_CLIENT: CallerClient = { surface: 'API', app: 'global-search' };

/** The most searches one AI question fans out into, and kinds of record each may name. */
export const AI_MAX_SEARCHES = 4;
export const AI_MAX_PROVIDERS_PER_SEARCH = 8;
export const AI_MAX_QUESTION_CHARS = 400;
/** How many hits the AI is shown to write its one-paragraph answer. */
export const AI_SUMMARY_HITS = 24;

/** The AI Features task keys (openaiUsage.tasks); each runs on the library prompt of the same key. */
export const AI_PLAN_TASK = 'search.global_plan';
export const AI_SUMMARY_TASK = 'search.global_summary';
