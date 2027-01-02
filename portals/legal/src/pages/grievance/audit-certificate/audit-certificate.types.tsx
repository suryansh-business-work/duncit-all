import { z } from 'zod';

type Translate = (key: string) => string;

/** What the yearly dark-pattern self-audit records. The server checks the same three things. */
export const makeAuditCertificateSchema = (t: Translate) =>
  z.object({
    audited_on: z
      .date({ error: t('legal.audit.neededDate') })
      .max(new Date(), t('legal.audit.future'))
      .nullable()
      .refine((day) => day !== null, t('legal.audit.neededDate')),
    certified_by: z.string().trim().min(1, t('legal.audit.neededName')).max(120),
  });

export interface AuditCertificateValues {
  audited_on: Date | null;
  certified_by: string;
}

/** The audit as the server holds it. */
export interface DarkPatternAudit {
  audited_on: string;
  certified_by: string;
  current: boolean;
}

export interface AuditCertificateInput {
  audited_on: string;
  certified_by: string;
}
