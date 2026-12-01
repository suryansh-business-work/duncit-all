import { z } from 'zod';
import { hasPlaceholder } from '@duncit/regex';
import type { Translate } from '@duncit/shell';
import { fillBlanks, type Blank, type readBlanks } from './blanks';

/** One answer for each blank, in the order the message has them. */
export interface BlanksValues {
  answers: { value: string }[];
}

export const blanksValues = (blanks: readonly Blank[]): BlanksValues => ({ answers: blanks.map(({ value }) => ({ value })) });

/** The answers by the blank they are for. */
export const answersByBlank = (blanks: readonly Blank[], { answers }: BlanksValues): ReadonlyMap<string, string> =>
  new Map(blanks.map(({ key }, at) => [key, answers[at]?.value ?? '']));

/** Every blank has an answer that is not a blank itself, and the whole message still fits the network. */
export const blanksSchema = (t: Translate, message: ReturnType<typeof readBlanks>, max: number) =>
  z.object({ answers: z.array(z.object({ value: z.string() })) }).superRefine((values, ctx) => {
    values.answers.forEach(({ value }, at) => {
      const issue = (key: string) => ctx.addIssue({ code: 'custom', path: ['answers', at, 'value'], message: t(key) });
      if (!value.trim()) issue('marketing.blanks.required');
      else if (hasPlaceholder(value)) issue('marketing.blanks.stillBlank');
    });
    const over = [...fillBlanks(message, answersByBlank(message.blanks, values))].length > max;
    if (over) ctx.addIssue({ code: 'custom', path: ['answers', values.answers.length - 1, 'value'], message: t('marketing.chats.messageTooLong', { vars: { max } }) });
  });

export interface BlanksFormProps {
  /** The message with its blanks. */
  text: string;
  /** The longest message the network takes. */
  max: number;
  /** Asked when Send was pressed: filling it in sends it. Otherwise it goes into the message box. */
  sending: boolean;
  onFilled: (text: string) => void;
  /** Use the message with its brackets as they are: edit it by hand, or send it as written. */
  onAsWritten: () => void;
  onCancel: () => void;
}
