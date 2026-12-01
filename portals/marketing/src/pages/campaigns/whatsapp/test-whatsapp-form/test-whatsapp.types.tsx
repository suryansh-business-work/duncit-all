import { z } from 'zod';
import { DIAL_CODE, PHONE_E164, PHONE_NUMBER_IN, toDigits } from '@duncit/regex';
import { DEFAULT_DIAL_CODE } from '@duncit/utils';
import type { DuncitUser } from '@duncit/user-context';
import type { T } from '../../labels';
import type { CampaignContact } from '../../queries';

/** Who a test goes to, as it is typed. */
export type TestWhatsappValues = CampaignContact;

export const NAME_MAX = 120;

/** The shortest a number is with its country code, and how long one may be before it can hold that code itself. */
const SHORTEST = 10;
const INDIA = toDigits(DEFAULT_DIAL_CODE);

/** The zeros a number is dialled with at home are not part of it. */
function withoutLeadingZeros(digits: string): string {
  let from = 0;
  while (digits[from] === '0') from += 1;
  return digits.slice(from);
}

/** A number as WhatsApp is given it: digits alone, with the country code first. One pasted whole has it already. */
export function addressOf({ extension, number }: Pick<TestWhatsappValues, 'extension' | 'number'>): string {
  const code = toDigits(extension);
  const own = withoutLeadingZeros(toDigits(number));
  return own.length > SHORTEST && own.startsWith(code) ? own : `${code}${own}`;
}

/** Whether WhatsApp can write to it, by the rule the server sends by: an international number and, in India, a mobile one. */
function isReachable(values: Pick<TestWhatsappValues, 'extension' | 'number'>): boolean {
  const address = addressOf(values);
  if (address.length < SHORTEST || !PHONE_E164.test(`+${address}`)) return false;
  return !address.startsWith(INDIA) || PHONE_NUMBER_IN.test(address.slice(INDIA.length));
}

/** Why the number cannot be sent to. That its country code is wrong is said of that. */
function numberProblem(t: T, values: Pick<TestWhatsappValues, 'extension' | 'number'>): string | null {
  if (!values.number) return t('marketing.campaigns.whatsapp.test.numberRequired');
  return !DIAL_CODE.test(values.extension) || isReachable(values) ? null : t('marketing.campaigns.whatsapp.test.numberInvalid');
}

export const testWhatsappSchema = (t: T) =>
  z
    .object({
      name: z
        .string()
        .trim()
        .min(1, t('marketing.campaigns.whatsapp.test.nameRequired'))
        .max(NAME_MAX, t('marketing.campaigns.whatsapp.tooLong', { vars: { max: NAME_MAX } })),
      extension: z.string().trim().regex(DIAL_CODE, t('marketing.campaigns.whatsapp.test.codeInvalid')),
      number: z.string().trim(),
    })
    .superRefine((values, context) => {
      const message = numberProblem(t, values);
      if (message) context.addIssue({ code: 'custom', path: ['number'], message });
    });

/** Opens on whoever is sending it: most often a test is for themselves. */
export const testValuesFor = (user: Pick<DuncitUser, 'full_name' | 'phone_extension' | 'phone_number'> | null | undefined): TestWhatsappValues => ({
  name: user?.full_name ?? '',
  extension: user?.phone_extension || DEFAULT_DIAL_CODE,
  number: user?.phone_number ?? '',
});

/** Who it goes to, as the API takes it. */
export const toContact = ({ name, extension, number }: TestWhatsappValues): CampaignContact => ({ name: name.trim(), extension: toDigits(extension), number: toDigits(number) });

export interface TestWhatsappFormProps {
  defaultValues: TestWhatsappValues;
  busy: boolean;
  errorMessage: string | null;
  onCancel: () => void;
  onSubmit: (to: CampaignContact) => void;
}
