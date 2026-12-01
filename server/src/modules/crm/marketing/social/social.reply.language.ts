import { HTTP_URLS_IN_TEXT } from '@utils/regex';
import { wordsOf } from './social.autoReply.match';

/**
 * The language a Direct Messages reply is written in: the one a marketer
 * picked, or (AUTO) the one the person writes in. The read is made here, not by
 * the AI, so the portal can show what it found before anything is drafted. It
 * only names a language it can tell: "ok", an emoji or a language it does not
 * know is null, and the AI is then asked to answer in whatever they wrote.
 */
export const SPOKEN_LANGUAGES = [
  'ENGLISH',
  'HINDI',
  'HINGLISH',
  'BENGALI',
  'GUJARATI',
  'KANNADA',
  'MALAYALAM',
  'MARATHI',
  'ODIA',
  'PUNJABI',
  'TAMIL',
  'TELUGU',
  'URDU',
] as const;
export type SpokenLanguage = (typeof SPOKEN_LANGUAGES)[number];

/** AUTO answers in the language the person wrote in. */
export const REPLY_LANGUAGES = ['AUTO', ...SPOKEN_LANGUAGES] as const;
export type ReplyLanguage = (typeof REPLY_LANGUAGES)[number];

/** As the AI is told it: the script matters as much as the language. */
const IN_WORDS: Readonly<Record<SpokenLanguage, string>> = {
  ENGLISH: 'English',
  HINDI: 'Hindi, in the Devanagari script',
  HINGLISH: 'Hinglish: everyday Hindi in Latin letters, mixed with common English words',
  BENGALI: 'Bengali, in the Bengali script',
  GUJARATI: 'Gujarati, in the Gujarati script',
  KANNADA: 'Kannada, in the Kannada script',
  MALAYALAM: 'Malayalam, in the Malayalam script',
  MARATHI: 'Marathi, in the Devanagari script',
  ODIA: 'Odia, in the Odia script',
  PUNJABI: 'Punjabi, in the Gurmukhi script',
  TAMIL: 'Tamil, in the Tamil script',
  TELUGU: 'Telugu, in the Telugu script',
  URDU: 'Urdu, in the Urdu script',
};

const AS_THEY_WROTE = 'the language and script the person wrote in';

/** One script, one language here; Devanagari is told apart below. */
const SCRIPTS: readonly (readonly [SpokenLanguage, RegExp])[] = [
  ['HINDI', /\p{Script=Devanagari}/gu],
  ['BENGALI', /\p{Script=Bengali}/gu],
  ['GUJARATI', /\p{Script=Gujarati}/gu],
  ['KANNADA', /\p{Script=Kannada}/gu],
  ['MALAYALAM', /\p{Script=Malayalam}/gu],
  ['ODIA', /\p{Script=Oriya}/gu],
  ['PUNJABI', /\p{Script=Gurmukhi}/gu],
  ['TAMIL', /\p{Script=Tamil}/gu],
  ['TELUGU', /\p{Script=Telugu}/gu],
  ['URDU', /\p{Script=Arabic}/gu],
];

/** Upper-cased, the way `wordsOf` hands words over. */
const lexicon = (list: string): ReadonlySet<string> => new Set(list.toUpperCase().split(' '));

/** Everyday Hindi in Latin letters. No word that is also English ("main", "to", "the", "is", "par") is here. */
const HINGLISH = lexicon(
  'hai hain hoon hun kya kyu kyun kyon kaise kaisa kaisi kab kaha kahan kidhar kitna kitne kitni nahi nahin nhi haan mujhe mujhko mera meri mere aap aapka aapke aapki aapko apna apne apni tum tumhara hume humein humko hamara ' +
    'karo karna karne karke karunga karungi kare karenge karte karta karti raha rahe rahi tha thi hoga hogi honge hua hui gaya gayi gaye chahiye batao bataiye bata dijiye dedo aaya aayi bhi aur lekin magar kyunki agar abhi ' +
    'wala wali wale kuch koi sab bahut bohot accha acha achha achhi theek thik bhai yaar paisa paise milega milegi milta sakta sakte sakti suno dekho matlab waha yaha yahan wahan iska uska isme usme kisi kaun konsa kaunsa shukriya dhanyavaad dhanyawad namaste'
);

/** English's small words: a sentence has several, a borrowed word has none. */
const ENGLISH = lexicon(
  'the is are am was were you your yours what how when where who why which can could please my for and to of in on at this that these those have has had do does did would want need there any will with we our us it its be been not much many much from about if or but so they he she his her an'
);

const MARATHI = lexicon('आहे आहेत मला तुम्ही आम्ही काय कधी कुठे कसे किती नाही हवे पाहिजे सांगा करायचे होते');
const HINDI = lexicon('है हैं मुझे आप तुम क्या कब कहाँ कहां कैसे कितना कितने नहीं चाहिए बताओ बताइए करना था थी और');

/** A script speaks for a message only when it is this much of its letters: one borrowed word does not. */
const SCRIPT_SHARE = 0.25;
const LEAST_LETTERS = 2;
/** The latest messages read, newest first, until one of them says. */
export const MESSAGES_READ = 12;

const countIn = (text: string, script: RegExp): number => [...text.matchAll(script)].length;
const hits = (said: readonly string[], known: ReadonlySet<string>): number => said.filter((word) => known.has(word)).length;

/** The language of the script most of a message is in, or null for Latin letters and no letters. */
function scriptOf(text: string): SpokenLanguage | null {
  const least = Math.max(LEAST_LETTERS, countIn(text, /\p{L}/gu) * SCRIPT_SHARE);
  const found = SCRIPTS.map(([language, script]) => ({ language, count: countIn(text, script) })).filter(({ count }) => count >= least);
  found.sort((a, b) => b.count - a.count);
  return found[0]?.language ?? null;
}

/** Hindi and Marathi share a script: their own small words tell them apart, and Hindi is the one when they do not. */
function devanagari(text: string): SpokenLanguage {
  const said = wordsOf(text);
  return hits(said, MARATHI) > hits(said, HINDI) ? 'MARATHI' : 'HINDI';
}

/** English or Hinglish, or null when the words could be either ("hi", "price?") or neither. */
function latin(text: string): SpokenLanguage | null {
  const said = wordsOf(text);
  const hindi = hits(said, HINGLISH);
  const english = hits(said, ENGLISH);
  if (hindi > 0 && hindi * 2 >= english) return 'HINGLISH';
  return english > 1 ? 'ENGLISH' : null;
}

/** The language of one message, or null when it does not say. */
export function languageOf(raw: string): SpokenLanguage | null {
  const text = raw.replaceAll(HTTP_URLS_IN_TEXT, ' ');
  const script = scriptOf(text);
  if (script === 'HINDI') return devanagari(text);
  return script ?? latin(text);
}

/** The language a person writes in, from their messages, oldest first: the latest one that says. */
export function detectLanguage(messages: readonly string[]): SpokenLanguage | null {
  for (const text of messages.slice(-MESSAGES_READ).reverse()) {
    const language = languageOf(text);
    if (language) return language;
  }
  return null;
}

export interface WrittenIn {
  /** Null when nobody picked one and the messages do not say. */
  language: SpokenLanguage | null;
  /** The language as the AI is told it. */
  words: string;
}

/** What a reply is written in: the language picked, or the one the person's messages (oldest first) are in. */
export function writtenIn(picked: ReplyLanguage, messages: readonly string[]): WrittenIn {
  const language = picked === 'AUTO' ? detectLanguage(messages) : picked;
  return { language, words: language ? IN_WORDS[language] : AS_THEY_WROTE };
}
