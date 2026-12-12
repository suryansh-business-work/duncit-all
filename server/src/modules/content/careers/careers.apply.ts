import { GraphQLError } from 'graphql';
import type { Types } from 'mongoose';
import { WebsiteContentModel } from '@modules/content/websiteContent/websiteContent.model';
import { sendEmail } from '@services/email/email.service';
import { consoleUrl } from '@modules/platform/portalMode/portalMode.links';
import { logs } from '@observability/log';
import { careerSettingsService, type CareerSettings } from './careerSettings.service';
import { jobStatusOf } from './jobStatus';

const refuse = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

export interface ApplicationInput {
  name: string;
  email: string;
  phone?: string;
  resume_url?: string;
}

export interface AppliedJob {
  title: string;
  hr_email: string;
  settings: CareerSettings;
}

/**
 * The server's answer to "may this be applied for". Null when the id is not a
 * Website-portal opening (a CMS site's career entry, or a role since deleted),
 * which is accepted as before.
 */
export async function assertCanApply(roleId: Types.ObjectId | null, input: ApplicationInput): Promise<AppliedJob | null> {
  if (!roleId) return null;
  const doc = await WebsiteContentModel.findOne({ _id: roleId, type: 'CAREERS' });
  if (!doc) return null;
  if (jobStatusOf(doc) !== 'OPEN') throw refuse('Applications for this role are closed.');
  const settings = await careerSettingsService.get();
  if (settings.require_phone && !input.phone) throw refuse('A phone number is required for this role.');
  if (settings.require_resume && !input.resume_url) throw refuse('A résumé link is required for this role.');
  return { title: doc.title, hr_email: doc.job?.hr_email || settings.hr_email, settings };
}

/** Tells HR about a new application. Never fails the applicant's submit. */
export async function notifyHrOfApplication(job: AppliedJob | null, application: ApplicationInput): Promise<void> {
  if (!job?.hr_email || !job.settings.notify_hr_on_application) return;
  try {
    await sendEmail({
      to: job.hr_email,
      subject: `New application for ${job.title}`,
      template: 'careers-new-application',
      vars: {
        job_title: job.title,
        applicant_name: application.name,
        applicant_email: application.email,
        applicant_phone: application.phone || '—',
        resume_url: application.resume_url || '—',
        applications_url: consoleUrl('website-app', '/job-applications') ?? '',
      },
    });
  } catch (error) {
    logs.server.warn('careers', 'notify-hr', { error, job: job.title });
  }
}
