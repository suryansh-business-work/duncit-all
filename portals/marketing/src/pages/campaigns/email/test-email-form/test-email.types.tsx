import { z } from 'zod';
import { isEmail } from '@duncit/regex';
import type { T } from '../../labels';

/** The server sends a test to at most this many addresses. */
export const MAX_TEST_ADDRESSES = 10;

export interface TestEmailValues {
  /** One address a line. */
  to: string;
}

/** The addresses of a list typed one to a line. A comma or a space between them will do as well. */
export const addressesIn = (typed: string): string[] =>
  typed
    .replaceAll(',', '\n')
    .replaceAll(' ', '\n')
    .split('\n')
    .map((address) => address.trim())
    .filter(Boolean);

/** Why a list of addresses cannot be used. Empty is for the caller to judge: a test needs one, the settings do not. */
export function addressesProblem(t: T, addresses: readonly string[]): string | null {
  const wrong = addresses.find((address) => !isEmail(address));
  if (wrong) return t('marketing.campaigns.test.invalid', { vars: { address: wrong } });
  return addresses.length > MAX_TEST_ADDRESSES ? t('marketing.campaigns.test.tooMany', { vars: { max: MAX_TEST_ADDRESSES } }) : null;
}

export const testEmailSchema = (t: T) =>
  z.object({ to: z.string() }).superRefine(({ to }, context) => {
    const addresses = addressesIn(to);
    const problem = addresses.length === 0 ? t('marketing.campaigns.test.required') : addressesProblem(t, addresses);
    if (problem) context.addIssue({ code: 'custom', path: ['to'], message: problem });
  });

export interface TestEmailFormProps {
  /** The addresses the settings keep for tests. */
  defaultTo: readonly string[];
  busy: boolean;
  errorMessage: string | null;
  onCancel: () => void;
  onSubmit: (addresses: string[]) => void;
}
