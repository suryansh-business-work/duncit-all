import { z } from 'zod';
import type { Translate } from '../../../lib/translate';

/** What the yearly dark-pattern self-audit records. The server checks the same three things. */
export const makeAuditCertificateSchema = (t: Translate) =>
  z.object({
    audited_on: z
      .date({ error: t('ecommPortal.legalDetails.auditNeededDate') })
      .max(new Date(), t('ecommPortal.legalDetails.auditFuture'))
      .nullable()
      .refine((day) => day !== null, t('ecommPortal.legalDetails.auditNeededDate')),
    certified_by: z.string().trim().min(1, t('ecommPortal.legalDetails.auditNeededName')).max(120),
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
