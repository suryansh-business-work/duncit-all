import { z } from 'zod';
import { isWhatsappNumber } from '@duncit/regex';
import type { Translate } from '../../i18n';
import { MAX_BOT_NUMBERS, MAX_TAKEOVER_HOURS, MAX_TEST_NUMBERS } from '../../limits';
import type { AutomationFlow, BotNumber } from '../../types';

/** The test numbers as typed: one per line, blanks ignored. */
export const testNumbersOf = (text: string): string[] =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

/**
 * A WhatsApp bot's own settings: the numbers it answers on, test mode and its
 * test numbers, and how long a person's reply keeps it quiet (OpenWA). The same
 * limits as the server's botSettings (see limits.ts). An empty number list
 * or test mode without a test number still saves — the server lists those as
 * issues that block activation, and the panel shows them.
 */
export const buildBotSettingsSchema = (t: Translate) =>
  z.object({
    numbers: z.array(z.string()).max(MAX_BOT_NUMBERS, t('ai.automation.bot.numbersMax', { vars: { max: MAX_BOT_NUMBERS } })),
    test_mode: z.boolean(),
    test_numbers_text: z.string().superRefine((text, ctx) => {
      const numbers = testNumbersOf(text);
      if (numbers.length > MAX_TEST_NUMBERS) {
        ctx.addIssue({ code: 'custom', message: t('ai.automation.bot.testNumbersMax', { vars: { max: MAX_TEST_NUMBERS } }) });
      }
      const invalid = numbers.find((number) => !isWhatsappNumber(number));
      if (invalid) ctx.addIssue({ code: 'custom', message: t('ai.automation.bot.testNumberInvalid', { vars: { number: invalid } }) });
    }),
    takeover_hours: z.coerce
      .number()
      .int(t('ai.automation.bot.takeoverInvalid', { vars: { max: MAX_TAKEOVER_HOURS } }))
      .min(0, t('ai.automation.bot.takeoverInvalid', { vars: { max: MAX_TAKEOVER_HOURS } }))
      .max(MAX_TAKEOVER_HOURS, t('ai.automation.bot.takeoverInvalid', { vars: { max: MAX_TAKEOVER_HOURS } })),
  });

export interface BotSettingsFormValues {
  numbers: string[];
  test_mode: boolean;
  /** One test number per line. */
  test_numbers_text: string;
  takeover_hours: number;
}

export const botSettingsValuesOf = (flow: Pick<AutomationFlow, 'numbers' | 'test_mode' | 'test_numbers' | 'takeover_hours'>): BotSettingsFormValues => ({
  numbers: [...flow.numbers],
  test_mode: flow.test_mode,
  test_numbers_text: flow.test_numbers.join('\n'),
  takeover_hours: flow.takeover_hours,
});

/** The saveAutomationFlow fields these settings own. */
export const botSettingsInput = (values: BotSettingsFormValues) => ({
  numbers: values.numbers,
  test_mode: values.test_mode,
  test_numbers: testNumbersOf(values.test_numbers_text),
  takeover_hours: Number(values.takeover_hours),
});

export interface BotSettingsFormProps {
  defaultValues: BotSettingsFormValues;
  /** The numbers the bot may answer on — the provider's, plus any saved one it no longer lists. */
  numbers: readonly BotNumber[];
  /** OpenWA only: a person's own reply pauses the bot in that chat. */
  showTakeover: boolean;
  submitting?: boolean;
  onSubmit: (values: BotSettingsFormValues) => Promise<void> | void;
}
