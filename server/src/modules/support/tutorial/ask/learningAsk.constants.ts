/**
 * Ask AI on the Learning platform: the numbers its parts agree on. Kept in one
 * place so the retrieval, the thread, the rate limit and their tests cannot drift.
 */

/** The OpenAI usage task: its AI Features switch, usage log rows and AI usage limits. */
export const LEARNING_ASK_TASK = 'learning.ask';
/** The AI Library prompt the answer is written from. */
export const LEARNING_ASK_PROMPT = 'learning.ask';

export const ASK_LANGUAGES = ['en', 'hi'] as const;
export type AskLanguage = (typeof ASK_LANGUAGES)[number];

// ---- the question ----------------------------------------------------------
export const QUESTION_MIN = 3;
export const QUESTION_MAX = 1000;

// ---- threads ---------------------------------------------------------------
/** Messages kept per thread (a question and its answer are two, as in the CRM lead chat); older ones roll off. */
export const THREAD_CAP = 50;
/** Past messages replayed to the model with each question. */
export const HISTORY_TURNS = 10;
/** Characters of each replayed message the model reads. */
export const HISTORY_CHARS = 700;

// ---- rate limit ------------------------------------------------------------
/** Questions one person may ask in the window; the answer to the next says when to try again. */
export const ASK_RATE_LIMIT = 20;
export const ASK_RATE_WINDOW_MS = 10 * 60_000;
/** The audit trail is kept this long. */
export const AUDIT_KEEP_SECONDS = 180 * 24 * 3600;

// ---- retrieval -------------------------------------------------------------
/** Characters of transcript sent to the model per question. */
export const CONTEXT_CHARS = 6000;
/** A transcript window grows to about this many characters before the next one starts. */
export const WINDOW_TARGET_CHARS = 450;
/** No window is longer than this, whatever one subtitle line holds. */
export const WINDOW_MAX_CHARS = 700;
/** Excerpts sent to the model, at most. */
export const MAX_EXCERPTS = 10;
/** Excerpts from one video, at most: a spread of videos beats one video five times. */
export const MAX_PER_VIDEO = 2;
/** Two excerpts of one video start at least this far apart. */
export const MIN_GAP_SEC = 45;
/** Query words kept; the rest of a long question adds noise, not signal. */
export const MAX_QUERY_TERMS = 12;
/** A video the person finished ranks this much higher than one they have not seen, and one they started a little less. */
export const BOOST_COMPLETED = 1.35;
export const BOOST_WATCHED = 1.2;
/** Characters of an excerpt shown on a source chip. */
export const SNIPPET_CHARS = 160;
/** Follow-up questions offered with an answer, and the length of each. */
export const MAX_FOLLOW_UPS = 3;
export const FOLLOW_UP_CHARS = 120;
/** The longest answer kept. */
export const ANSWER_MAX_CHARS = 4000;
/** The outline of portals and playlists sent so the answer can say where to look. */
export const OUTLINE_CHARS = 1200;
export const OUTLINE_PLAYLISTS_PER_PORTAL = 8;

/** How long the transcript index is reused before the captions are read again. */
export const INDEX_TTL_MS = 5 * 60_000;
/** Caption rows read per query while the index is built, so memory stays flat. */
export const INDEX_CHUNK = 100;
