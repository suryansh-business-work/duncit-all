import { z } from 'zod';
import type { SimulatorAccountInput, SimulatorAccountMetadataInput } from '@duncit/gql-types';
import { DIAL_CODE } from '@duncit/regex';
import { text, whole, type RuleMessages } from '../../settings/forms/rules';
import { hasSignInDetails } from '../labels';
import type { AccountRow, VaultApplication } from '../queries';
import { BLANK_SIGN_IN, checkSignIn, signInShape, type SignInMessages } from '../sign-in';

const AUTH_TYPES = ['GUEST', 'EMAIL_PASSWORD', 'PHONE_PASSWORD', 'HUMAN_ASSISTED'] as const;

export const ROTATE_DAYS_MAX = 365;

/** Where an account belongs: fixed once it is made. */
export type AccountHome = Pick<VaultApplication, 'key' | 'environment'>;

export interface AccountMessages extends RuleMessages, SignInMessages {
  application: string;
  countryCode: string;
  date: string;
}

/**
 * One account. `creating` adds its application and its sign-in details: the
 * first never changes, and the second is only typed again when it is rotated.
 */
export const accountSchema = (m: AccountMessages, creating: boolean) =>
  z
    .object({
      label: text(m, 3, 80),
      application_id: z.string(),
      role_label: text(m, 2, 60),
      expected_roles: z.array(z.string()),
      auth_type: z.enum(AUTH_TYPES),
      phone_extension: z.string().trim(),
      allowed_operations: z.array(z.string()).min(1, m.pickOne),
      ai_allowed: z.boolean(),
      expires_at: z.date({ error: m.date }).nullable(),
      rotate_every_days: whole(m, 0, ROTATE_DAYS_MAX),
      notes: text(m, 0, 500),
      ...signInShape(m),
    })
    .superRefine((form, ctx) => {
      const report = (field: string, message: string) => ctx.addIssue({ code: 'custom', path: [field], message });
      if (form.auth_type === 'PHONE_PASSWORD' && !DIAL_CODE.test(form.phone_extension)) report('phone_extension', m.countryCode);
      if (!creating) return;
      if (!form.application_id) report('application_id', m.application);
      checkSignIn(form.auth_type, form, m, report);
    });

export type AccountForm = z.infer<ReturnType<typeof accountSchema>>;

export const BLANK_ACCOUNT: AccountForm = {
  label: '',
  application_id: '',
  role_label: '',
  expected_roles: [],
  auth_type: 'EMAIL_PASSWORD',
  phone_extension: '',
  allowed_operations: ['MANUAL', 'AUTOMATION', 'RECORDING'],
  ai_allowed: false,
  expires_at: null,
  rotate_every_days: 0,
  notes: '',
  ...BLANK_SIGN_IN,
};

/** A stored account, as the form edits it. The server does not send the country code back, so it is typed again. */
export const toAccountForm = (row: AccountRow): AccountForm => ({
  ...BLANK_ACCOUNT,
  label: row.label,
  role_label: row.role_label,
  expected_roles: row.expected_roles,
  auth_type: row.auth_type,
  allowed_operations: row.allowed_operations,
  ai_allowed: row.ai_allowed,
  expires_at: row.expires_at ? new Date(row.expires_at) : null,
  rotate_every_days: row.rotate_every_days,
  notes: row.notes,
});

export const toMetadataInput = (form: AccountForm, home: AccountHome): SimulatorAccountMetadataInput => ({
  label: form.label,
  application_key: home.key,
  environment: home.environment,
  role_label: form.role_label,
  expected_roles: form.expected_roles,
  auth_type: form.auth_type,
  phone_extension: form.auth_type === 'PHONE_PASSWORD' ? form.phone_extension : '',
  allowed_operations: form.allowed_operations,
  ai_allowed: form.ai_allowed,
  expires_at: form.expires_at?.toISOString() ?? null,
  rotate_every_days: form.rotate_every_days,
  notes: form.notes,
});

/** Details typed before the method was changed to one without any are not sent. */
export function toAccountInput(form: AccountForm, home: AccountHome): SimulatorAccountInput {
  const details = hasSignInDetails(form.auth_type) ? { identifier: form.identifier, password: form.password } : BLANK_SIGN_IN;
  return { ...toMetadataInput(form, home), ...details };
}
