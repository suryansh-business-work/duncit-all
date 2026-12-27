/** "Real Chicken \u2013 Named animal protein first." split at its first spaced dash or its colon. */
const FACT = /^([^:\n]{2,60}?)(?:\s+[\u2013\u2014-]\s+|:\s+)(\S.*)$/;

/** Fewer than this and the text is prose that happens to hold a dash. */
const MIN_FACTS = 2;

export interface ProductFact {
  name: string;
  text: string;
}

/**
 * An operator's text as rows: the lines written "Name \u2013 what it does" become
 * facts, the others stay as prose. A text with too few such lines is all prose.
 */
export function splitFacts(text: string): { facts: ProductFact[]; prose: string } {
  const facts: ProductFact[] = [];
  const prose: string[] = [];
  for (const line of text.split('\n').map((part) => part.trim())) {
    const match = FACT.exec(line);
    if (match) facts.push({ name: match[1], text: match[2] });
    // A line that only introduces the list ("What they do:") has nothing left to introduce.
    else if (line && !line.endsWith(':')) prose.push(line);
  }
  return facts.length < MIN_FACTS ? { facts: [], prose: text.trim() } : { facts, prose: prose.join('\n') };
}
