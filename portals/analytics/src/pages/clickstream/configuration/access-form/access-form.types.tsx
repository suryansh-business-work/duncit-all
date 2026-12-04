import { z } from 'zod';
import type { ClickstreamAccessInput } from '@duncit/gql-types';

/** A person's grant must end within this many days (the server holds the same line). */
export const MAX_PERSON_GRANT_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;
const NOTE_MAX = 500;

export interface AccessMessages {
  subjectRequired: string;
  permissionsRequired: string;
  noteTooLong: string;
  personEnd: string;
}

export const accessSchema = (messages: AccessMessages, now: () => Date = () => new Date()) =>
  z
    .object({
      subject_type: z.enum(['ROLE', 'USER']),
      subject: z.string().trim().min(1, messages.subjectRequired),
      permissions: z.array(z.string()).min(1, messages.permissionsRequired),
      note: z.string().trim().max(NOTE_MAX, messages.noteTooLong),
      expires_at: z.date().nullable(),
    })
    .superRefine((values, ctx) => {
      if (values.subject_type !== 'USER') return;
      const limit = now().getTime() + MAX_PERSON_GRANT_DAYS * DAY_MS;
      const end = values.expires_at?.getTime();
      if (end === undefined || Number.isNaN(end) || end <= now().getTime() || end > limit) {
        ctx.addIssue({ code: 'custom', path: ['expires_at'], message: messages.personEnd });
      }
    });

export type AccessValues = z.infer<ReturnType<typeof accessSchema>>;

export const emptyAccess = (subjectType: 'ROLE' | 'USER' = 'USER'): AccessValues => ({ subject_type: subjectType, subject: '', permissions: [], note: '', expires_at: null });

export const toAccessInput = (values: AccessValues): ClickstreamAccessInput => ({
  subject_type: values.subject_type,
  subject: values.subject.trim(),
  permissions: values.permissions,
  note: values.note.trim() || null,
  expires_at: values.subject_type === 'USER' && values.expires_at ? values.expires_at.toISOString() : null,
});
