import type { McpTool } from '@microservices/mcp/tools/tool.types';
import { categoryLabel } from '@microservices/mcp/catalog/categories';
import { isAppOperation } from '../rbac/askDuncit.capabilities';

/**
 * Which tools a request is about.
 *
 * A plain word match over hundreds of tools ranked "Find pods near me" below a
 * dozen unrelated `pods_*` operations, and found nothing at all for a question
 * in Hinglish. Here the words are first turned into the ones Duncit's tools are
 * named with (Hindi, Hinglish and everyday English), then scored so that a rare
 * word counts for more than one half the tools share, and a person's own reads
 * and the operations their app sends come first.
 *
 * Ranking only. What a person may run is decided in rbac/askDuncit.capabilities.
 */

/** Everyday words → the words Duncit's tools use. Keys are lower case. */
const VOCABULARY: Readonly<Record<string, readonly string[]>> = {
  // Hinglish / Hindi in Latin letters
  mera: ['my'], mere: ['my'], meri: ['my'], apna: ['my'], apne: ['my'], apni: ['my'], mujhe: ['my'], hamara: ['my'],
  dikhao: ['show'], dikha: ['show'], batao: ['show'], bata: ['show'],
  banao: ['create'], bana: ['create'], banana: ['create'], banani: ['create'],
  badlo: ['update'], badal: ['update'], badalna: ['update'], sudharo: ['update'],
  hatao: ['delete', 'remove'], hata: ['delete', 'remove'], mitao: ['delete'],
  radd: ['cancel'], chhodo: ['leave', 'cancel'], nikalna: ['leave', 'withdraw'],
  paisa: ['wallet', 'payment'], paise: ['wallet', 'payment'], rupaye: ['wallet', 'payment'], kharcha: ['payment'],
  wapas: ['refund'], wapasi: ['refund'],
  naam: ['name', 'profile'], pata: ['address'], umar: ['profile'], tasveer: ['photo', 'profile'],
  dost: ['follow', 'followers'], log: ['members'], sadasya: ['members'],
  paas: ['nearby', 'near'], nazdeek: ['nearby', 'near'], kareeb: ['nearby', 'near'], aaspaas: ['nearby', 'near'],
  shikayat: ['ticket', 'support'], madad: ['support', 'help'], samasya: ['ticket', 'support'],
  suchna: ['notification'], khabar: ['notification'],
  jagah: ['venue', 'location'], shahar: ['location'], sehat: ['health'],
  // Devanagari
  'मेरा': ['my'], 'मेरे': ['my'], 'मेरी': ['my'], 'दिखाओ': ['show'], 'बताओ': ['show'], 'पैसा': ['wallet', 'payment'], 'पैसे': ['wallet', 'payment'],
  'नाम': ['name', 'profile'], 'पास': ['nearby', 'near'], 'टिकट': ['ticket'], 'बुकिंग': ['booking', 'membership'], 'मदद': ['support', 'help'], 'शिकायत': ['ticket', 'support'],
  // English
  event: ['pod'], events: ['pod'], meetup: ['pod'], meetups: ['pod'], activity: ['pod'], activities: ['pod'], session: ['pod'],
  pods: ['pod'], clubs: ['club'], venues: ['venue'], hosts: ['host'], tickets: ['ticket'],
  group: ['club'], groups: ['club'], community: ['club'], communities: ['club'],
  booking: ['membership', 'memberships', 'booking'], bookings: ['membership', 'memberships', 'booking'], booked: ['membership', 'memberships', 'booking'],
  joined: ['membership', 'memberships', 'joined'], upcoming: ['membership', 'memberships', 'pod'],
  balance: ['wallet', 'coin', 'balance'], money: ['wallet', 'payment'], earning: ['earnings', 'wallet'], earned: ['earnings'],
  points: ['coin'], coins: ['coin'], reward: ['coin'], rewards: ['coin'],
  voucher: ['gift', 'coupon'], vouchers: ['gift', 'coupon'], discount: ['coupon'], offer: ['coupon', 'offers'],
  alert: ['notification'], alerts: ['notification'], notifications: ['notification'],
  complaint: ['ticket', 'support'], problem: ['ticket', 'support'], issue: ['ticket', 'support'],
  payout: ['withdrawal', 'withdrawals', 'payouts'], cashout: ['withdrawal', 'withdrawals'],
  phone: ['profile', 'contact'], number: ['profile', 'contact'], mobile: ['profile', 'contact'], email: ['profile', 'contact'], bio: ['profile'], photo: ['profile'],
  friend: ['follow', 'followers'], friends: ['follow', 'followers'],
  nearby: ['near', 'nearby'], around: ['near', 'nearby'],
  orders: ['order'], product: ['products', 'order'], saved: ['saved'], review: ['reviews', 'ratings', 'feedback'],
};

/** Words that say nothing about which tool is meant. */
const NOISE = new Set([
  'a', 'an', 'the', 'is', 'are', 'am', 'do', 'does', 'can', 'could', 'i', 'me', 'you', 'of', 'to', 'for', 'in', 'on', 'at', 'it', 'this', 'that', 'and', 'or', 'please', 'want', 'need', 'how', 'what', 'which', 'with', 'from', 'be', 'have', 'has', 'tell', 'give', 'get', 'any', 'some', 'duncit', 'app', 'find', 'show', 'list', 'check', 'see', 'hi', 'hello',
  'hai', 'hain', 'ho', 'ka', 'ke', 'ki', 'ko', 'se', 'mein', 'kya', 'kaise', 'kaun', 'kab', 'kitna', 'kitne', 'kitni', 'wala', 'wale', 'aur', 'bhi', 'toh', 'karo', 'kar', 'karna', 'karni', 'chahiye', 'aas', 'sab', 'sabhi',
]);

const splitWords = (text: string): string[] => text.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);

/** A question as the words tools are matched by: the meaningful ones plus what they mean in Duncit's terms. */
export function searchTerms(text: string): string[] {
  const out = new Set<string>();
  for (const word of splitWords(text)) {
    const meanings = VOCABULARY[word];
    if (meanings) for (const meaning of meanings) out.add(meaning);
    if (!NOISE.has(word) && word.length > 1) out.add(word);
  }
  return [...out].filter((word) => word !== 'show');
}

interface ToolWords {
  name: ReadonlySet<string>;
  title: ReadonlySet<string>;
  area: ReadonlySet<string>;
  text: ReadonlySet<string>;
}

const wordsCache = new WeakMap<McpTool, ToolWords>();

/** A plural also answers to its singular ("pods" ↔ "pod"), so neither form misses. */
function withSingulars(words: readonly string[]): Set<string> {
  const out = new Set(words);
  for (const word of words) if (word.length > 3 && word.endsWith('s')) out.add(word.slice(0, -1));
  return out;
}

function wordsOfTool(tool: McpTool): ToolWords {
  const cached = wordsCache.get(tool);
  if (cached) return cached;
  const words: ToolWords = {
    name: withSingulars(tool.name.split('_')),
    title: withSingulars(splitWords(tool.title)),
    area: withSingulars(splitWords(`${tool.category} ${categoryLabel(tool.category)}`)),
    text: withSingulars(splitWords(tool.description)),
  };
  wordsCache.set(tool, words);
  return words;
}

const matches = (words: ReadonlySet<string>, term: string): boolean =>
  words.has(term) || (term.length > 3 && term.endsWith('s') && words.has(term.slice(0, -1)));

/** How much one term says about one tool: its name most, its description least. */
function termWeight(words: ToolWords, term: string): number {
  if (matches(words.name, term)) return 8;
  if (matches(words.title, term)) return 5;
  if (matches(words.area, term)) return 2;
  return matches(words.text, term) ? 1.5 : 0;
}

export interface RankedTool {
  tool: McpTool;
  score: number;
}

/** The tools a request is about, best first. */
export function rankTools(tools: readonly McpTool[], question: string, limit: number): RankedTool[] {
  const exact = question.trim().toLowerCase();
  const terms = searchTerms(question);
  if (!terms.length && !tools.some((tool) => tool.name === exact)) return [];
  const total = Math.max(tools.length, 1);
  const rarity = new Map(
    terms.map((term) => {
      const holders = tools.filter((tool) => matches(wordsOfTool(tool).name, term)).length;
      return [term, Math.log(1 + total / (1 + holders))] as const;
    })
  );
  const personal = terms.includes('my');
  const wantsChange = /\b(create|update|delete|remove|cancel|leave|follow|unfollow|send|book|join|add|edit|change|set|save|withdraw|host)\b/.test(terms.join(' '));
  const scored = tools.map((tool): RankedTool => {
    if (tool.name === exact) return { tool, score: 1000 };
    const words = wordsOfTool(tool);
    let score = 0;
    for (const term of terms) score += termWeight(words, term) * (rarity.get(term) ?? 1);
    if (score === 0) return { tool, score };
    if (isAppOperation(tool)) score *= 1.5;
    if (words.name.has('my')) score *= personal ? 1.6 : 1.15;
    if (tool.risk !== 'READ' && !wantsChange) score *= 0.5;
    return { tool, score };
  });
  return scored
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.tool.name.localeCompare(b.tool.name))
    .slice(0, limit);
}
