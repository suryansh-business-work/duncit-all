import { z } from 'zod';
import type { Translate } from '../shared';

/** The server's own ceilings (openwa.resolver.ts INPUT_MAX, openwa.runner.ts reason). */
export const INPUT_MAX = 20_000;
export const REASON_MAX = 500;

interface SchemaNode {
  type?: string | string[];
  properties?: Record<string, SchemaNode>;
  required?: string[];
  examples?: unknown[];
  default?: unknown;
  enum?: unknown[];
}

const EMPTY_BY_TYPE: Record<string, () => unknown> = { array: () => [], number: () => 0, integer: () => 0, boolean: () => false, string: () => '' };

function sampleOf(node: SchemaNode): unknown {
  if (node.examples?.length) return node.examples[0];
  if (node.default !== undefined) return node.default;
  if (node.enum?.length) return node.enum[0];
  const type = Array.isArray(node.type) ? node.type[0] : node.type;
  if (type === 'object') return objectOf(node);
  return (EMPTY_BY_TYPE[type ?? 'string'] ?? EMPTY_BY_TYPE.string)();
}

function objectOf(node: SchemaNode): Record<string, unknown> {
  return Object.fromEntries((node.required ?? []).map((key) => [key, sampleOf(node.properties?.[key] ?? {})]));
}

/** The arguments a capability needs, as a JSON object to fill in: each required field with its example or an empty value. */
export function exampleInput(schemaJson: string | null | undefined): string {
  if (!schemaJson) return '{}';
  try {
    return JSON.stringify(objectOf(JSON.parse(schemaJson) as SchemaNode), null, 2);
  } catch {
    return '{}';
  }
}

const isJsonObject = (text: string): boolean => {
  try {
    const value: unknown = JSON.parse(text);
    return !!value && typeof value === 'object' && !Array.isArray(value);
  } catch {
    return false;
  }
};

/** `needsReason` says whether a capability changes something (WRITE or DESTRUCTIVE): then a reason is kept in the audit log. */
export function makeRunCapabilitySchema(t: Translate, needsReason: (op: string) => boolean) {
  return z
    .object({
      capability: z.string().min(1, t('openwa.run.pickCapability')),
      input_json: z.string().max(INPUT_MAX, t('openwa.form.tooLong', { vars: { max: INPUT_MAX } })).refine((text) => text.trim() === '' || isJsonObject(text), t('openwa.run.badJson')),
      reason: z.string().trim().max(REASON_MAX, t('openwa.form.tooLong', { vars: { max: REASON_MAX } })),
    })
    .refine((values) => !needsReason(values.capability) || values.reason !== '', { message: t('openwa.run.reasonRequired'), path: ['reason'] });
}

export type RunCapabilityValues = z.output<ReturnType<typeof makeRunCapabilitySchema>>;
