import { CALM, callout, cta, detailRows, intro, shell } from './mjml';
import { v, type EmailDef } from './catalogue.types';

/**
 * Careers: the mail HR gets for a new application from duncit.com/careers.
 * Seeded on boot and edited in the Communications portal's Email Templates —
 * never a local .mjml. It greets nobody by name: it goes to the address saved
 * in Website portal > Careers > Settings, which may be a shared inbox.
 */
const K = 'email.careersNewApplication';

export const CAREERS_EMAILS: readonly EmailDef[] = [
  {
    slug: 'careers-new-application',
    name: 'Careers: New Job Application',
    description: 'The HR address of a job post, when somebody applies on duncit.com/careers.',
    audience: 'ADMIN',
    category: 'internal',
    fires: 'An application is submitted for an open job post',
    subject: 'New application for {{job_title}}',
    footerNote: `{{t:${K}.footer}}`,
    vars: [
      v('job_title', 'The job applied for.', 'QA Tester'),
      v('applicant_name', 'Who applied.', 'Meera Nair'),
      v('applicant_email', 'The applicant’s email.', 'meera@example.com'),
      v('applicant_phone', 'The applicant’s phone, or a dash.', '+919876543210'),
      v('resume_url', 'The résumé link given, or a dash.', 'https://drive.google.com/…'),
      v('applications_url', 'The Website portal’s Job Applications inbox.', 'https://website.duncit.com/job-applications'),
    ],
    mjml: shell(
      `${K}.title`,
      [
        intro(`${K}.title`, `${K}.body`),
        callout(CALM, `${K}.job`, 'job_title'),
        detailRows([
          { labelKey: `${K}.name`, valueVar: 'applicant_name' },
          { labelKey: `${K}.email`, valueVar: 'applicant_email' },
          { labelKey: `${K}.phone`, valueVar: 'applicant_phone' },
          { labelKey: `${K}.resume`, valueVar: 'resume_url' },
        ]),
        cta(`${K}.cta`, 'applications_url'),
      ].join('\n'),
      `${K}.body`
    ),
  },
];

export const CAREERS_EMAIL_FALLBACK: Record<string, string> = {
  'email.careersNewApplication.title': 'New job application',
  'email.careersNewApplication.body': 'Somebody applied for a role on duncit.com/careers.',
  'email.careersNewApplication.job': 'Role',
  'email.careersNewApplication.name': 'Name',
  'email.careersNewApplication.email': 'Email',
  'email.careersNewApplication.phone': 'Phone',
  'email.careersNewApplication.resume': 'Résumé',
  'email.careersNewApplication.cta': 'Open job applications',
  'email.careersNewApplication.footer': 'You are receiving this because this address is set as the HR email for careers.',
};
