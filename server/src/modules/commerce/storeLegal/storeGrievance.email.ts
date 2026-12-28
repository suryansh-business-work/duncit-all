import { sendEmail } from '@services/email/email.service';
import type { RedressStatus } from '@services/redress/redress.model';
import type { IStoreGrievance } from './storeGrievance.model';
import { storeLegalInfoService } from './storeLegalInfo.service';

/** The store officer on one line, from whatever is filled in. */
async function officerLine(): Promise<string> {
  const { officer } = await storeLegalInfoService.get();
  if (!officer.name) return '';
  return [officer.name, officer.designation, officer.email, officer.phone, officer.address].filter(Boolean).join(' · ');
}

/** The complainant's copy of what they wrote, with its number. Answers whether it was handed to a mail provider. */
export async function sendStoreGrievanceAcknowledgement(doc: IStoreGrievance): Promise<boolean> {
  const grievanceNo = String(doc.grievance_no);
  const sent = await sendEmail({
    to: doc.email,
    subject: `We have your complaint — ${grievanceNo}`,
    template: 'store-grievance-received',
    category: 'legal',
    vars: {
      name: doc.name,
      grievance_no: grievanceNo,
      order_no: doc.order_no || '—',
      subject: doc.subject,
      description: doc.description,
      officer_block: (await officerLine()) || '—',
    },
  });
  return !sent.skipped;
}

/** RECEIVED is absent on purpose: arriving there is the acknowledgement above. */
const STATUS_TEMPLATES: Partial<Record<RedressStatus, string>> = {
  IN_REVIEW: 'store-grievance-in-review',
  RESOLVED: 'store-grievance-resolved',
  REJECTED: 'store-grievance-rejected',
};

export async function sendStoreGrievanceUpdate(doc: IStoreGrievance): Promise<void> {
  const template = STATUS_TEMPLATES[doc.status];
  if (!template) return;
  const grievanceNo = String(doc.grievance_no);
  await sendEmail({
    to: doc.email,
    subject: grievanceNo,
    template,
    category: 'legal',
    vars: { name: doc.name, grievance_no: grievanceNo, subject: doc.subject, resolution: doc.resolution || '—' },
  });
}
