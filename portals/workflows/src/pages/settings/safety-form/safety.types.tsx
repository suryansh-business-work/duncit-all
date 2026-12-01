import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import { linesOf } from '../../../lib/format';
import type { Settings } from '../../../lib/types';

/** The server's own bound (settings.service). */
export const BLOCKED_MAX = 500;

export const buildSafetySchema = (t: Translate) =>
  z.object({
    always_ask_categories: z.array(z.string()),
    blocked_tools: z.string().refine((text) => linesOf(text).length <= BLOCKED_MAX, t('workflows.step.max', { vars: { max: BLOCKED_MAX } })),
  });

export interface SafetyValues {
  always_ask_categories: string[];
  /** One tool a line. */
  blocked_tools: string;
}

export const safetyValues = (settings: Settings): SafetyValues => ({ always_ask_categories: [...settings.always_ask_categories], blocked_tools: settings.blocked_tools.join('\n') });

export const safetyInput = (values: SafetyValues) => ({ always_ask_categories: values.always_ask_categories, blocked_tools: [...new Set(linesOf(values.blocked_tools))] });

export interface SafetyFormProps {
  settings: Settings;
  categories: readonly { key: string; label: string }[];
  busy: boolean;
  onSubmit: (values: SafetyValues) => Promise<void>;
}
