import { written } from '../../email/email-copy';

const START = '{{';
const END = '}}';

/** An end that nothing began. */
const strayIn = (text: string): string[] => (text.includes(END) ? [END] : []);

/** What a value names between double braces, as it is written there. One that is never closed counts as well, and so does an end that nothing began. */
export function namedIn(value: string): string[] {
  const [before, ...parts] = value.split(START);
  const named = parts.flatMap((part) => {
    const end = part.indexOf(END);
    return end < 0 ? [`${START}${part}`] : [written(part.slice(0, end)), ...strayIn(part.slice(end + END.length))];
  });
  return [...strayIn(before), ...named];
}

/** The variables there are, as they are written; null until they are known. */
export type KnownVariables = ReadonlySet<string> | null;

export const knownVariables = (names: readonly string[]): ReadonlySet<string> => new Set(names.map(written));

/** The first thing between braces that is no variable: the server refuses it, as it would be sent as it is. */
export const unknownIn = (value: string, known: KnownVariables): string | undefined => known ? namedIn(value).find((name) => !known.has(name)) : undefined;

/**
 * What the audience check asks about a message's values: the variables they
 * name, once each. Nobody is left out for what is the same for everybody, so
 * typing that asks nothing.
 */
export function variablesToCheck(values: readonly { value: string }[], known: KnownVariables): string[] | undefined {
  const named = new Set(values.flatMap(({ value }) => namedIn(value)).filter((name) => known?.has(name)));
  return named.size > 0 ? [...named].sort((a, b) => a.localeCompare(b)) : undefined;
}
