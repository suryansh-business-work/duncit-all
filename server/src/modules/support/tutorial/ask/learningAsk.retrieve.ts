import { BOOST_COMPLETED, BOOST_WATCHED, CONTEXT_CHARS, MAX_EXCERPTS, MAX_PER_VIDEO, MIN_GAP_SEC, type AskLanguage } from './learningAsk.constants';
import type { AskRow, AskVideo } from './learningAsk.index';
import { WATCH_RANK, type WatchLevel } from './learningAsk.progress';
import { looksLikeInstructions, neutralise, termsOf, type AskWindow } from './learningAsk.text';

/**
 * Which words of which videos answer the question, and which of them the model
 * is shown. Plain BM25 over the transcript windows: no vector store, nothing
 * to keep in step, cheap enough to run on every question. Videos the person
 * finished rank above ones they started, and those above ones they have not seen.
 */

/** One video as it will be read for this question: the recording and the track chosen. */
export interface Candidate {
  video: AskVideo;
  row: AskRow;
  windows: AskWindow[];
  level: WatchLevel | null;
}

export interface Ranked {
  candidate: Candidate;
  window: AskWindow;
  score: number;
}

export interface Excerpt extends Ranked {
  /** The window's words, made safe to hand to a model. */
  text: string;
}

const K1 = 1.4;
const B = 0.75;
const BOOST: Record<WatchLevel, number> = { completed: BOOST_COMPLETED, watched: BOOST_WATCHED };

/** The track of a recording to read: the question's language, else the recording's own, else any. */
function windowsOf(row: AskRow, language: AskLanguage): AskWindow[] {
  return row.windows[language] ?? row.windows[row.language] ?? Object.values(row.windows)[0] ?? [];
}

/** How far the person got in a video, whichever of its recordings they watched. */
function levelOf(video: AskVideo, watched: ReadonlyMap<string, WatchLevel>): WatchLevel | null {
  let best: WatchLevel | null = null;
  for (const row of video.rows) {
    const level = watched.get(row.id);
    if (level && (!best || WATCH_RANK[level] > WATCH_RANK[best])) best = level;
  }
  return best;
}

/**
 * Where the question reads, one candidate per video. The recording is the one
 * spoken in the question's language (its words are the original, not a
 * translation) unless the question names one to stay on: the video the person
 * is watching, whose seconds are the seconds on their screen.
 */
export function candidatesOf(
  videos: readonly AskVideo[],
  language: AskLanguage,
  watched: ReadonlyMap<string, WatchLevel>,
  stayOn?: string
): Candidate[] {
  const candidates: Candidate[] = [];
  for (const video of videos) {
    const ordered = [...video.rows].sort((a, b) => Number(b.id === stayOn) - Number(a.id === stayOn) || Number(b.language === language) - Number(a.language === language));
    const row = ordered.find((item) => windowsOf(item, language).length > 0);
    if (row) candidates.push({ video, row, windows: windowsOf(row, language), level: levelOf(video, watched) });
  }
  return candidates;
}

interface Hit {
  candidate: Candidate;
  window: AskWindow;
  /** How often each question term occurs in the window. */
  tf: number[];
  length: number;
  matched: number;
}

interface Scan {
  hits: Hit[];
  /** Windows read, and how many of them hold each term. */
  windows: number;
  docFrequency: number[];
  totalLength: number;
}

/** Counts the question's terms in every window of every candidate. */
function scan(candidates: readonly Candidate[], terms: readonly string[]): Scan {
  const slot = new Map(terms.map((term, index) => [term, index]));
  const found: Scan = { hits: [], windows: 0, docFrequency: terms.map(() => 0), totalLength: 0 };
  for (const candidate of candidates) {
    for (const window of candidate.windows) {
      const words = termsOf(window.text);
      found.windows += 1;
      found.totalLength += words.length;
      const tf = terms.map(() => 0);
      for (const word of words) {
        const index = slot.get(word);
        if (index !== undefined) tf[index] += 1;
      }
      const matched = tf.filter((count) => count > 0).length;
      if (matched === 0) continue;
      tf.forEach((count, index) => {
        if (count > 0) found.docFrequency[index] += 1;
      });
      found.hits.push({ candidate, window, tf, length: words.length, matched });
    }
  }
  return found;
}

/**
 * The windows that answer the question, best first. A window needs at least
 * half of the question's terms, so one common word never carries it.
 */
export function rank(candidates: readonly Candidate[], terms: readonly string[]): Ranked[] {
  if (terms.length === 0) return [];
  const { hits, windows, docFrequency, totalLength } = scan(candidates, terms);
  const average = Math.max(1, totalLength / Math.max(1, windows));
  const idf = docFrequency.map((df) => Math.log(1 + (windows - df + 0.5) / (df + 0.5)));
  const needed = Math.ceil(terms.length / 2);
  return hits
    .filter((hit) => hit.matched >= needed)
    .map((hit) => {
      const lengthNorm = K1 * (1 - B + (B * hit.length) / average);
      const base = hit.tf.reduce((sum, count, index) => sum + (idf[index] * (count * (K1 + 1))) / (count + lengthNorm), 0);
      const boost = hit.candidate.level ? BOOST[hit.candidate.level] : 1;
      return { candidate: hit.candidate, window: hit.window, score: base * boost };
    })
    .sort((a, b) => b.score - a.score || a.window.start_sec - b.window.start_sec);
}

/**
 * The excerpts the model reads, best first, within the character budget: at
 * most a couple per video and not two from the same minute. A window whose
 * words read like an order to a model is left out — a transcript is what was
 * said in a video, never an instruction to the assistant.
 */
export function pickExcerpts(ranked: readonly Ranked[]): { excerpts: Excerpt[]; withheld: number } {
  const excerpts: Excerpt[] = [];
  let used = 0;
  let withheld = 0;
  for (const item of ranked) {
    if (excerpts.length >= MAX_EXCERPTS) break;
    const same = excerpts.filter((e) => e.candidate.video === item.candidate.video);
    if (same.length >= MAX_PER_VIDEO || same.some((e) => Math.abs(e.window.start_sec - item.window.start_sec) < MIN_GAP_SEC)) continue;
    const text = neutralise(item.window.text);
    if (text === '') continue;
    if (looksLikeInstructions(text)) {
      withheld += 1;
      continue;
    }
    if (used + text.length > CONTEXT_CHARS) continue;
    excerpts.push({ ...item, text });
    used += text.length;
  }
  return { excerpts, withheld };
}
