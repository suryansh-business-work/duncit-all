import { onboardingQuestionService, type KnowledgeEntry } from '@modules/survey/onboardingQuestion.service';
import { navigationMap } from './askBot.catalog';
import type { BotDefinition } from './askBot.bots';

/**
 * How much of the onboarding knowledge one question may carry into the prompt.
 * Enough for a few hundred typical answers; past it, the entries that share the
 * most words with the question go in first and the rest are left out.
 */
export const KNOWLEDGE_BUDGET = 24_000;

/** Short words ("is", "the", "ka") match everything and rank nothing. */
const MIN_WORD = 3;

const wordsOf = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= MIN_WORD);

const formatEntry = (entry: KnowledgeEntry): string => {
  const tags = entry.tags.length ? `\nTags: ${entry.tags.join(', ')}` : '';
  return `[${entry.kind}] Q: ${entry.question}\nA: ${entry.answer}${tags}`;
};

/**
 * The knowledge block for the Onboarding AI.
 *
 * Every active entry, when they all fit. When they do not, each is scored by how
 * many of the question's words appear in it — a hit in the question or a tag
 * counts double, since that is what the entry is about — and the best go in
 * until the budget is spent. Ties keep the table's own order, so what the team
 * sorted first wins.
 */
export function onboardingKnowledgeText(
  entries: readonly KnowledgeEntry[],
  query: string,
  budget = KNOWLEDGE_BUDGET
): string {
  if (!entries.length) return 'NONE';
  const formatted = entries.map(formatEntry);
  const total = formatted.reduce((sum, text) => sum + text.length + 2, 0);
  if (total <= budget) return formatted.join('\n\n');

  const wanted = new Set(wordsOf(query));
  const scored = entries.map((entry, index) => {
    const heading = new Set(wordsOf(`${entry.question} ${entry.tags.join(' ')}`));
    const body = new Set(wordsOf(entry.answer));
    let score = 0;
    for (const word of wanted) {
      if (heading.has(word)) score += 2;
      else if (body.has(word)) score += 1;
    }
    return { index, score };
  });
  scored.sort((a, b) => b.score - a.score || a.index - b.index);

  const picked: string[] = [];
  let used = 0;
  for (const { index } of scored) {
    const text = formatted[index];
    if (used + text.length + 2 > budget) continue;
    picked.push(text);
    used += text.length + 2;
  }
  return picked.length ? picked.join('\n\n') : 'NONE';
}

/**
 * The prompt variables a bot is filled with for one question. `query` is the
 * question plus the person's recent turns, so a follow-up ("and for venues?")
 * still finds what the conversation is about.
 */
export async function botVariables(bot: BotDefinition, query: string): Promise<Record<string, string>> {
  if (bot.key === 'onboarding') {
    return { knowledge: onboardingKnowledgeText(await onboardingQuestionService.knowledge(), query) };
  }
  return { navigation_map: navigationMap() };
}
