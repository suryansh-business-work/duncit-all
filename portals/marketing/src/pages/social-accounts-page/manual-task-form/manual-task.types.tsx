import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import type { SocialAccount } from '../queries';
import type { ManualTaskAction, SocialManualTaskInput } from '../manual-tasks/manualTasks.queries';

/** The same bounds the server holds (social.manualTasks.ts). */
export const MANUAL_TASK_LIMITS = { highlight: 50, permalink: 500, instructions: 1000, note: 500 } as const;

/** Each action's Localization key, written out so the translation gate sees it used. */
export const ACTION_LABEL: Record<ManualTaskAction, string> = {
  ADD_TO_HIGHLIGHT: 'marketing.socialTasks.actionAdd',
  CREATE_HIGHLIGHT: 'marketing.socialTasks.actionCreate',
  CHANGE_HIGHLIGHT_COVER: 'marketing.socialTasks.actionCover',
  OTHER: 'marketing.socialTasks.actionOther',
};

const HIGHLIGHT_ACTIONS = new Set<ManualTaskAction>(['ADD_TO_HIGHLIGHT', 'CREATE_HIGHLIGHT', 'CHANGE_HIGHLIGHT_COVER']);
export const needsHighlight = (action: ManualTaskAction) => HIGHLIGHT_ACTIONS.has(action);

/** An https link on instagram.com, as the server takes it. */
export function isInstagramLink(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && (url.hostname === 'instagram.com' || url.hostname === 'www.instagram.com');
  } catch {
    return false;
  }
}

export type ManualTaskValues = SocialManualTaskInput;

export const manualTaskDefaults = (accounts: readonly SocialAccount[]): ManualTaskValues => ({
  account_id: accounts.find((account) => account.platform === 'INSTAGRAM')?.id ?? '',
  action: 'ADD_TO_HIGHLIGHT',
  highlight: '',
  permalink: '',
  instructions: '',
});

export const manualTaskSchema = (t: Translate) =>
  z
    .object({
      account_id: z.string().min(1, t('marketing.socialTasks.accountRequired')),
      action: z.enum(['ADD_TO_HIGHLIGHT', 'CREATE_HIGHLIGHT', 'CHANGE_HIGHLIGHT_COVER', 'OTHER']),
      highlight: z.string().trim().max(MANUAL_TASK_LIMITS.highlight, t('marketing.socialTasks.tooLong', { vars: { max: MANUAL_TASK_LIMITS.highlight } })),
      permalink: z
        .string()
        .trim()
        .max(MANUAL_TASK_LIMITS.permalink, t('marketing.socialTasks.tooLong', { vars: { max: MANUAL_TASK_LIMITS.permalink } }))
        .refine((value) => value === '' || isInstagramLink(value), t('marketing.socialTasks.permalinkInvalid')),
      instructions: z.string().trim().max(MANUAL_TASK_LIMITS.instructions, t('marketing.socialTasks.tooLong', { vars: { max: MANUAL_TASK_LIMITS.instructions } })),
    })
    .superRefine((task, ctx) => {
      if (needsHighlight(task.action) && !task.highlight) ctx.addIssue({ code: 'custom', path: ['highlight'], message: t('marketing.socialTasks.highlightRequired') });
      if (task.action === 'OTHER' && !task.instructions) ctx.addIssue({ code: 'custom', path: ['instructions'], message: t('marketing.socialTasks.instructionsRequired') });
    });

export interface ManualTaskFormProps {
  accounts: readonly SocialAccount[];
  onSubmit: (values: ManualTaskValues) => Promise<void> | void;
  onCancel: () => void;
}
