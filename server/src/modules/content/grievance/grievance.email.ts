import { sendEmail } from '@services/email/email.service';
import { settingsService } from '@modules/platform/settings/settings.service';
import { GrievanceOfficerModel } from './grievanceOfficer.model';
import type { GrievanceStatus, IGrievanceTicket } from './grievanceTicket.model';

/**
 * The officer's details as one readable block.
 *
 * Built from whatever is filled in rather than a fixed four lines, so an
 * officer with no address published does not send an email with a dangling
 * empty line under their phone number.
 */
async function officerBlock(): Promise<string> {
  const officer = await GrievanceOfficerModel.findOne({ key: 'default' });
  if (!officer?.name) return '';
  return [officer.name, officer.designation, officer.email, officer.phone, officer.address]
    .map((line) => (line ?? '').trim())
    .filter(Boolean)
    .join(' · ');
}

/**
 * Tell the complainant their grievance was received, and give them its id.
 *
 * The id is the whole point of the email: it is what they quote when they
 * chase it, and the only thing they have that proves they raised it at all.
 * Answers whether it was handed to a mail provider, so a held or refused email
 * is not recorded as an acknowledgement.
 */
export async function sendGrievanceAcknowledgement(input: IGrievanceTicket): Promise<boolean> {
  const branding = await settingsService.getBranding();
  const appName = branding?.app_name || 'Duncit';
  const sent = await sendEmail({
    to: input.email,
    subject: `${input.grievance_no} — ${appName}`,
    template: 'grievance-received',
    category: 'legal',
    vars: {
      name: input.name,
      grievance_no: input.grievance_no ?? '',
      subject: input.subject,
      description: input.description,
      officer_block: await officerBlock(),
      app_name: appName,
      logo_url: branding?.logo_url || 'https://duncit.com/duncit-logo.svg',
    },
  });
  return !sent.skipped;
}

/**
 * The template for each status the complainant is told about. RECEIVED is
 * absent on purpose: arriving there is the acknowledgement above, and a
 * reopened grievance is already in their inbox under that number.
 */
const STATUS_TEMPLATES: Partial<Record<GrievanceStatus, string>> = {
  IN_REVIEW: 'grievance-in-review',
  RESOLVED: 'grievance-resolved',
  REJECTED: 'grievance-rejected',
};

/** Tell the complainant their grievance moved, and — when it closed — why. */
export async function sendGrievanceStatusUpdate(input: IGrievanceTicket): Promise<void> {
  const template = STATUS_TEMPLATES[input.status];
  if (!template) return;
  await sendEmail({
    to: input.email,
    subject: input.grievance_no ?? '',
    template,
    category: 'legal',
    vars: {
      name: input.name,
      grievance_no: input.grievance_no ?? '',
      subject: input.subject,
      resolution: input.resolution || '—',
    },
  });
}
