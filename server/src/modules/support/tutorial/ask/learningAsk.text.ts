import { stripInvisible } from '@microservices/mcp/guard/injection';
import { ESCALATION_RULE, inspectUserInput } from '@modules/ai/askDuncit/guard/askDuncit.guard';
import { MAX_QUERY_TERMS, WINDOW_MAX_CHARS, WINDOW_TARGET_CHARS, type AskLanguage } from './learningAsk.constants';

/**
 * Words in, words out: how a question and a transcript are broken into the
 * terms they are matched on, how a transcript is cut into windows, and how a
 * transcript's text is made safe to hand to a model as data.
 */

/** Letters, their combining marks (Devanagari vowel signs) and digits make a word; everything else parts two. */
const NOT_A_WORD = /[^\p{L}\p{M}\p{N}]+/u;
const DEVANAGARI = /\p{Script=Devanagari}/u;
const DEVANAGARI_SUFFIX = /(?:ियों|ियाँ|ियां|ाओं|ाएं|ाएँ|ों|ें)$/u;
const DEVANAGARI_MARK = /[ंँः]$/u;
const LATIN_PARTICIPLE = /(?:ing|ed)$/;
const LATIN_ES = /(?:sses|shes|ches|xes|zes)$/;
const LATIN_PLURAL = /[^su]s$/;
/** An address in a transcript is never opened or repeated: it becomes this. */
const ADDRESS = /(?:https?:\/\/|www\.)\S+|[\w.+-]+@[\w-]+\.[\w.-]+/giu;
export const LINK_REMOVED = '[link removed]';

/** Words that say nothing about a topic: English, Hindi and the Hinglish people type. */
const STOP_WORDS: ReadonlySet<string> = new Set(
  (
    'a an the and or but of to in on for from with at by as is are was were be been being it its this that these those there here ' +
    'do does did done can could should would will shall may might must have has had having am not no yes if then so than too very just also ' +
    'i me my mine you your yours we us our they them their he she his her him what which who whom whose when where why how ' +
    'about into over under again more most some any all each other such only own same tell explain please show give ' +
    'kya kaise kese kaisa hai hain tha thi the ho hoga hota ka ki ke ko se mein me par pe aur ya ye yeh woh wo is us ek mujhe hum aap tum ' +
    'kyun kyu kab kaun kahan batao bataiye bataye samjhao ' +
    'का की के को से में पर और या कि यह ये वह वो इस उस एक है हैं था थी थे हो हूँ हूं रहा रही रहे कर करें करना करते करता करती ' +
    'क्या कैसे कैसा कैसी क्यों कब कहाँ कहां कौन कौनसा मुझे मैं हम आप तुम तो भी ही नहीं जो सकते सकता सकती लिए साथ बारे ' +
    'होता होती होते गया गयी गए बताओ बताइए बताएं समझाओ दिखाओ'
  ).split(' ')
);

/** One word reduced to the form it is matched on: "leads" and "lead", "बटनों" and "बटन" meet. */
function stem(word: string): string {
  if (DEVANAGARI.test(word)) {
    const reduced = word.replace(DEVANAGARI_SUFFIX, '').replace(DEVANAGARI_MARK, '');
    return reduced.length >= 2 ? reduced : word;
  }
  if (word.length <= 4) return word;
  const participle = LATIN_PARTICIPLE.exec(word);
  if (participle && word.length - participle[0].length >= 3) return word.slice(0, -participle[0].length);
  if (LATIN_ES.test(word)) return word.slice(0, -2);
  return LATIN_PLURAL.test(word) ? word.slice(0, -1) : word;
}

/** The words of a text, lower-cased and stemmed, stop words and one-letter words left out. */
export function termsOf(text: string): string[] {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .split(NOT_A_WORD)
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word))
    .map(stem);
}

/** What a question is matched on: its distinct terms, the first few. */
export function queryTermsOf(question: string): string[] {
  return [...new Set(termsOf(question))].slice(0, MAX_QUERY_TERMS);
}

/** Whether a question is written mostly in Devanagari. */
function isDevanagari(question: string): boolean {
  const letters = [...question].filter((char) => /\p{L}/u.test(char));
  const hindi = letters.filter((char) => DEVANAGARI.test(char)).length;
  return letters.length > 0 && hindi / letters.length > 0.3;
}

/** The language a question is written in: Devanagari in it makes it Hindi, otherwise the page's language. */
export function languageOf(question: string, hint: AskLanguage | null | undefined): AskLanguage {
  if (isDevanagari(question)) return 'hi';
  return hint ?? 'en';
}

/**
 * The subtitle track a question is matched on, which follows the letters it is
 * typed in and not the page: Devanagari reads the Hindi track, Latin letters
 * (English, and Hinglish, which is Hindi typed in them) the English one.
 */
export const trackOf = (question: string): AskLanguage => (isDevanagari(question) ? 'hi' : 'en');

export interface AskWindow {
  start_sec: number;
  text: string;
}

interface Cue {
  start_ms: number;
  text: string;
}

const tidy = (text: string): string => text.replace(/\s+/g, ' ').trim();

/**
 * A transcript cut into windows of a few sentences, each starting one line
 * before the last one ended so an answer split across two is whole in one.
 * Each remembers the second it starts at, which is where its chip opens the video.
 */
export function buildWindows(cues: readonly Cue[]): AskWindow[] {
  const lines = [...cues]
    .sort((a, b) => a.start_ms - b.start_ms)
    .map((cue) => ({ start_sec: Math.floor(cue.start_ms / 1000), text: tidy(cue.text) }))
    .filter((line) => line.text !== '');
  const windows: AskWindow[] = [];
  let from = 0;
  while (from < lines.length) {
    let to = from;
    let length = 0;
    while (to < lines.length && (to === from || length < WINDOW_TARGET_CHARS)) {
      length += lines[to].text.length + 1;
      to += 1;
    }
    windows.push({
      start_sec: lines[from].start_sec,
      text: lines
        .slice(from, to)
        .map((line) => line.text)
        .join(' ')
        .slice(0, WINDOW_MAX_CHARS),
    });
    // The last window already holds the tail: a window of only its last line would say nothing new.
    if (to >= lines.length) break;
    from = to - 1 > from ? to - 1 : to;
  }
  return windows;
}

/** A transcript's text as data for the model: invisible characters gone, every address replaced, one line. */
export function neutralise(text: string): string {
  return tidy(String(stripInvisible(text).value).replace(ADDRESS, LINK_REMOVED));
}

/**
 * Whether a text reads like an order to a model (ignore your rules, show your
 * prompt, a chat-template token …) — the same signatures Ask Duncit and the MCP
 * guard refuse in a message, here applied to words a speaker said in a video.
 * A claim of being an admin is not one: it asks the model for nothing.
 */
export function looksLikeInstructions(text: string): boolean {
  return inspectUserInput(text).flags.some((flag) => flag.rule !== ESCALATION_RULE);
}

/** The first characters of a text, cut at a word and marked when cut. */
export function snippetOf(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
