import { written, writtenWithFallback } from '../../email/email-copy';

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

/** One variable of a value, as it is written there. */
export interface UsedVariable {
  token: string;
  name: string;
  /** What somebody with none reads; empty when they are left out. */
  fallback: string;
}

/** What parts a variable from its fallback. */
const BAR = '|';
/** What neither may hold: the server would read it as part of the braces. */
const RESERVED = /[{}|]/;

/** {{first_name}} or {{first_name|there}} as its parts; null for anything else between braces. */
function asVariable(token: string): UsedVariable | null {
  if (!token.startsWith(START) || !token.endsWith(END)) return null;
  const [name, fallback = '', ...more] = token.slice(START.length, -END.length).split(BAR);
  return more.length > 0 || [name, fallback].some((part) => RESERVED.test(part)) ? null : { token, name, fallback };
}

/** The variables there are, as they are written; null until they are known. */
export type KnownVariables = ReadonlySet<string> | null;

export const knownVariables = (names: readonly string[]): ReadonlySet<string> => new Set(names.map(written));

/** The variables of a value that there are, in the order they are written, once each. */
export function usedIn(value: string, known: KnownVariables): UsedVariable[] {
  const used = new Map<string, UsedVariable>();
  for (const token of namedIn(value)) {
    const variable = asVariable(token);
    if (variable && known?.has(written(variable.name)) && !used.has(variable.name)) used.set(variable.name, variable);
  }
  return [...used.values()];
}

/** The first thing between braces that is no variable: the server refuses it, as it would be sent as it is. */
export function unknownIn(value: string, known: KnownVariables): string | undefined {
  if (!known) return undefined;
  return namedIn(value).find((token) => !known.has(written(asVariable(token)?.name ?? token)));
}

/** The variable a value is, and nothing else; null for a text, or a text with variables in it. */
export function mappedTo(value: string, known: KnownVariables): UsedVariable | null {
  const [variable] = usedIn(value, known);
  return variable?.token === value.trim() ? variable : null;
}

/** A value with this variable's fallback put everywhere it is named. */
export function giveFallback(value: string, name: string, fallback: string): string {
  const said = fallback.replaceAll(/[{}|]/g, '');
  const token = said ? writtenWithFallback(name, said) : written(name);
  const mine = new Set(namedIn(value).filter((one) => asVariable(one)?.name === name));
  return [...mine].reduce((text, one) => text.split(one).join(token), value);
}

/** A value as somebody with nothing on record reads it, as far as it has fallbacks. */
export const asFallback = (value: string): string =>
  namedIn(value).reduce((text, token) => text.split(token).join(asVariable(token)?.fallback.trim() || token), value);

export const hasFallback = (value: string): boolean => asFallback(value) !== value;

/** What stands for a fallback where what it says makes no difference. */
const ANY_FALLBACK = '-';

/**
 * What the audience check asks about a message's values: the variables they
 * name, once each, and whether they have a fallback. Nobody is left out for what
 * is the same for everybody, so typing that asks nothing.
 */
export function variablesToCheck(values: readonly { value: string }[], known: KnownVariables): string[] | undefined {
  const named = new Set(
    values.flatMap(({ value }) => usedIn(value, known)).map(({ name, fallback }) => (fallback.trim() ? writtenWithFallback(name, ANY_FALLBACK) : written(name))),
  );
  return named.size > 0 ? [...named].sort((a, b) => a.localeCompare(b)) : undefined;
}
