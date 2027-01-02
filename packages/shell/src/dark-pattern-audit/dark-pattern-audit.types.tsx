import { z } from 'zod';

/** The translate function of the portal using the form. */
export type AuditTranslate = (key: string) => string;

/** The portal's own wording: each key is one line of its form. */
export interface DarkPatternAuditKeys {
  hint: string;
  current: string;
  expired: string;
  auditedOn: string;
  certifiedBy: string;
  certifiedByHint: string;
  save: string;
  neededDate: string;
  future: string;
  neededName: string;
}

/** What the yearly dark-pattern self-audit records. The server checks the same three things. */
export const makeDarkPatternAuditSchema = (t: AuditTranslate, keys: DarkPatternAuditKeys) =>
  z.object({
    audited_on: z
      .date({ error: t(keys.neededDate) })
      .max(new Date(), t(keys.future))
      .nullable()
      .refine((day) => day !== null, t(keys.neededDate)),
    certified_by: z.string().trim().min(1, t(keys.neededName)).max(120),
  });

export interface DarkPatternAuditValues {
  audited_on: Date | null;
  certified_by: string;
}

/** The audit as the server holds it. */
export interface DarkPatternAudit {
  audited_on: string;
  certified_by: string;
  current: boolean;
}

export interface DarkPatternAuditInput {
  audited_on: string;
  certified_by: string;
}
