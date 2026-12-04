import { z } from 'zod';
import type { ClickstreamExclusionsInput } from '@duncit/gql-types';
import { MAX_REASON, MIN_REASON } from '../../common/reason-form';
import { splitList } from '../../data/delete-scope/delete-scope.types';

/** The longest screen or component name the server keeps. */
export const MAX_NAME = 160;

export interface ExclusionsMessages {
  nothing: string;
  both: string;
  tooLong: string;
  reasonRequired: string;
  reasonTooLong: string;
}

const LISTS = ['add_screens', 'remove_screens', 'add_components', 'remove_components'] as const;

export const exclusionsSchema = (messages: ExclusionsMessages) =>
  z
    .object({
      add_screens: z.string(),
      remove_screens: z.string(),
      add_components: z.string(),
      remove_components: z.string(),
      reason: z.string().trim().min(MIN_REASON, messages.reasonRequired).max(MAX_REASON, messages.reasonTooLong),
    })
    .superRefine((values, ctx) => {
      const fail = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
      if (LISTS.every((list) => splitList(values[list]).length === 0)) fail('add_screens', messages.nothing);
      for (const list of LISTS) if (splitList(values[list]).some((name) => name.length > MAX_NAME)) fail(list, messages.tooLong);
      const overlap = (add: string, remove: string) => splitList(add).some((name) => splitList(remove).includes(name));
      if (overlap(values.add_screens, values.remove_screens)) fail('remove_screens', messages.both);
      if (overlap(values.add_components, values.remove_components)) fail('remove_components', messages.both);
    });

export type ExclusionsValues = z.infer<ReturnType<typeof exclusionsSchema>>;

export const EMPTY_EXCLUSIONS: ExclusionsValues = { add_screens: '', remove_screens: '', add_components: '', remove_components: '', reason: '' };

export const toExclusionsInput = (values: ExclusionsValues): ClickstreamExclusionsInput => ({
  add_screens: splitList(values.add_screens),
  remove_screens: splitList(values.remove_screens),
  add_components: splitList(values.add_components),
  remove_components: splitList(values.remove_components),
  reason: values.reason.trim(),
});
