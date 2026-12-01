import { useMemo } from 'react';
import type { Resolver } from 'react-hook-form';
import type { FieldValues } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from '@duncit/app-settings';
import { DIGITS, isHostname } from '@duncit/regex';

/**
 * The building blocks of every form on the administration pages. They only
 * save a round trip: the server checks each value again, with the same bounds.
 */

/** The validation copy, passed in translated: a schema renders no English. */
export interface RuleMessages {
  between: (min: number, max: number) => string;
  length: (min: number, max: number) => string;
  pickOne: string;
  pickPerson: string;
  lineLength: (max: number) => string;
  lineCount: (max: number) => string;
  hosts: string;
}

export function useRuleMessages(): RuleMessages {
  const { t } = useTranslation();
  return useMemo(
    () => ({
      between: (min, max) => t('simulatorAdmin.rules.between', { vars: { min, max } }),
      length: (min, max) => t('simulatorAdmin.rules.length', { vars: { min, max } }),
      pickOne: t('simulatorAdmin.rules.pickOne'),
      pickPerson: t('simulatorAdmin.rules.pickPerson'),
      lineLength: (max) => t('simulatorAdmin.rules.lineLength', { vars: { max } }),
      lineCount: (max) => t('simulatorAdmin.rules.lineCount', { vars: { max } }),
      hosts: t('simulatorAdmin.rules.hosts'),
    }),
    [t],
  );
}

/** A resolver whose form values are the schema's own output: number boxes are coerced on submit. */
export const resolverOf = <T extends FieldValues>(schema: z.ZodType<T>): Resolver<T, unknown, T> =>
  zodResolver(schema as never) as unknown as Resolver<T, unknown, T>;

/** A whole number within the server's bounds. */
export const whole = (m: RuleMessages, min: number, max: number) =>
  z.coerce.number({ error: m.between(min, max) }).int(m.between(min, max)).min(min, m.between(min, max)).max(max, m.between(min, max));

/** Trimmed text within the server's bounds; a minimum of 0 makes it optional. */
export const text = (m: RuleMessages, min: number, max: number) => z.string().trim().min(min, m.length(min, max)).max(max, m.length(min, max));

/** What a list box holds, one entry a line, without blanks or repeats. */
export const linesOf = (value: string): string[] => [
  ...new Set(
    value
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean),
  ),
];

const LINE_MAX = 200;

/** A list box: one entry a line. */
export const lines = (m: RuleMessages, max: number) =>
  z
    .string()
    .refine((value) => linesOf(value).every((line) => line.length <= LINE_MAX), m.lineLength(LINE_MAX))
    .refine((value) => linesOf(value).length <= max, m.lineCount(max));

/** The names of this machine, which only a local application may use. */
const LOCAL_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', 'host.docker.internal']);

export const isLocalHost = (host: string): boolean => LOCAL_HOSTS.has(host);

/** A public host name: it ends in letters, so an IP address is not one. */
export const isPublicHost = (host: string): boolean => isHostname(host) && !DIGITS.test(host.slice(host.lastIndexOf('.') + 1));

/** The hosts of a list box, in the form they are stored in. */
export const hostsOf = (value: string): string[] => linesOf(value.toLowerCase());

/** A list box of host names. */
export const hosts = (m: RuleMessages, max: number, allowed: (host: string) => boolean = isPublicHost) =>
  lines(m, max).refine((value) => hostsOf(value).every(allowed), m.hosts);

const HEX = new Set('0123456789abcdef');
const ID_LENGTH = 24;

/** The shape of a person's id. */
export const isPersonId = (value: string): boolean => value.length === ID_LENGTH && [...value].every((char) => HEX.has(char));

/** People, by id. */
export const people = (m: RuleMessages, min: number, max: number) =>
  z
    .array(z.string())
    .min(min, m.pickPerson)
    .max(max, m.lineCount(max))
    .refine((ids) => ids.every(isPersonId), m.pickPerson);
