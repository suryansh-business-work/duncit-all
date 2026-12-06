import { z } from 'zod';
import { isEmail, isHostname } from '@duncit/regex';
import { fallbackT, type Translate } from '@duncit/shell';
import type { GoogleDriveShareRole, GoogleDriveShareType } from '@duncit/gql-types';
import { SHARE_LIMITS, SHARE_ROLES, SHARE_TYPES } from '../copy';
import type { DriveShareInput } from '../queries';

/** What the share form holds: who gets access, how much, and the optional note Google emails them. */
export interface ShareFormValues {
  type: GoogleDriveShareType;
  role: GoogleDriveShareRole;
  email: string;
  domain: string;
  notify: boolean;
  message: string;
}

const TYPES = SHARE_TYPES as readonly [GoogleDriveShareType, ...GoogleDriveShareType[]];
const ROLES = SHARE_ROLES as readonly [GoogleDriveShareRole, ...GoogleDriveShareRole[]];

/** A domain as the server takes it: a hostname of two labels or more, without the trailing root dot. */
const isShareDomain = (value: string): boolean => isHostname(value) && !value.endsWith('.');

/** The server's own rules (googleDrive.inputs.ts shareSchema), field by field. */
export const shareSchema = (t: Translate = fallbackT) =>
  z
    .object({
      type: z.enum(TYPES, { error: t('marketing.googleDrive.shareTypeRequired') }),
      role: z.enum(ROLES, { error: t('marketing.googleDrive.shareRoleRequired') }),
      email: z.string().trim().max(SHARE_LIMITS.email, t('marketing.googleDrive.shareEmailTooLong')),
      domain: z.string().trim().max(SHARE_LIMITS.domain, t('marketing.googleDrive.shareDomainTooLong')),
      notify: z.boolean(),
      message: z.string().trim().max(SHARE_LIMITS.message, t('marketing.googleDrive.shareMessageTooLong', { vars: { max: String(SHARE_LIMITS.message) } })),
    })
    .superRefine((values, ctx) => {
      if ((values.type === 'USER' || values.type === 'GROUP') && !isEmail(values.email)) {
        ctx.addIssue({ code: 'custom', path: ['email'], message: t('marketing.googleDrive.shareEmailRequired') });
      }
      if (values.type === 'DOMAIN' && !isShareDomain(values.domain)) {
        ctx.addIssue({ code: 'custom', path: ['domain'], message: t('marketing.googleDrive.shareDomainRequired') });
      }
      // Anyone holding the link could change or delete it: never offered.
      if (values.type === 'ANYONE' && values.role === 'WRITER') {
        ctx.addIssue({ code: 'custom', path: ['role'], message: t('marketing.googleDrive.shareAnyoneWriter') });
      }
    });

export const blankShareValues = (): ShareFormValues => ({ type: 'USER', role: 'READER', email: '', domain: '', notify: true, message: '' });

/** The share as the API takes it: only the fields its kind uses, trimmed; the email note only to people and groups who are told. */
export function toShareInput(file: string, values: ShareFormValues): DriveShareInput {
  const base: DriveShareInput = { file, type: values.type, role: values.role };
  if (values.type === 'DOMAIN') return { ...base, domain: values.domain.trim() };
  if (values.type === 'ANYONE') return base;
  const message = values.notify ? values.message.trim() : '';
  return { ...base, email: values.email.trim(), notify: values.notify, ...(message ? { message } : {}) };
}

export interface ShareFormProps {
  defaultValues: ShareFormValues;
  busy: boolean;
  /** Resolves true when the access was given, so the form empties for the next one. */
  onSubmit: (values: ShareFormValues) => Promise<boolean>;
}
