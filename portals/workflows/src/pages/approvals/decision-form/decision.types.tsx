import { z } from 'zod';
import type { Translate } from '@duncit/shell';

/** The server's own bound (approvals.service). */
export const NOTE_MAX = 1000;

interface Choices {
  options: readonly { key: string; label: string }[];
}

/** Approving one that asks which needs the option; a refusal does not. */
export const buildDecisionSchema = ({ options }: Choices, t: Translate) =>
  z
    .object({ approve: z.boolean(), choice: z.string(), note: z.string().trim().max(NOTE_MAX, t('workflows.approvals.noteLong')) })
    .refine((values) => !values.approve || !options.length || options.some((option) => option.key === values.choice), { path: ['choice'], message: t('workflows.step.required') });

export interface DecisionValues {
  approve: boolean;
  choice: string;
  note: string;
}

export interface AnswerInput {
  approve: boolean;
  choice: string | null;
  note: string;
}

export const answerInput = ({ approve, choice, note }: DecisionValues): AnswerInput => ({ approve, choice: approve && choice ? choice : null, note });

export interface DecisionFormProps extends Choices {
  busy: boolean;
  onSubmit: (input: AnswerInput) => Promise<void>;
}
