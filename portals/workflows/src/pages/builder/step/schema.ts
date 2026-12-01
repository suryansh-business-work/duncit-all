import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import type { FieldSpec } from '../../../lib/types';

/** The rules a kind's settings follow, built from what the server says each one takes. */

const isBlank = (value: unknown): boolean => value === undefined || value === null || (typeof value === 'string' && value.trim() === '') || (Array.isArray(value) && value.length === 0);

function problemWith(field: FieldSpec, value: unknown, t: Translate): string | null {
  if (isBlank(value)) return field.required ? t('workflows.step.required') : null;
  if (field.type !== 'NUMBER') return null;
  const number = Number(value);
  if (!Number.isFinite(number)) return t('workflows.step.number');
  if (field.min !== null && number < field.min) return t('workflows.step.min', { vars: { min: field.min } });
  if (field.max !== null && number > field.max) return t('workflows.step.max', { vars: { max: field.max } });
  return null;
}

export function stepSchema(fields: readonly FieldSpec[], t: Translate) {
  return z.looseObject({}).superRefine((values: Record<string, unknown>, ctx) => {
    for (const field of fields) {
      const message = problemWith(field, values[field.name], t);
      if (message) ctx.addIssue({ code: 'custom', path: [field.name], message });
    }
  });
}
