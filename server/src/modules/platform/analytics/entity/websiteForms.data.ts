import { NewsletterSubscriberModel, type NewsletterSource } from '@modules/crm/newsletter/newsletter.model';
import { ContactSubmissionModel, type ContactStatus } from '@modules/crm/contact/contact.model';
import { JobApplicationModel, type JobApplicationStatus } from '@modules/content/jobApplication/jobApplication.model';
import { inRange, type AnalyticsWindow } from './window';
import { perDay, tallyOf, type CountRow, type PeriodDayKey, type Tally } from './aggregates';
import { countMap } from './shapes';

/**
 * What the Website Forms analytics page reads: newsletter sign-ups, contact
 * messages and job applications, from the rows the Website console lists.
 */

/** Every value each form's rows can carry, in the order the console shows them. */
export const NEWSLETTER_SOURCES: readonly NewsletterSource[] = ['WEBSITE_FOOTER', 'WEBSITE_PAGE', 'MWEB', 'ECOMM_STORE', 'ADMIN', 'OTHER'];
export const CONTACT_STATUSES: readonly ContactStatus[] = ['NEW', 'IN_PROGRESS', 'RESOLVED', 'ARCHIVED'];
export const APPLICATION_STATUSES: readonly JobApplicationStatus[] = ['NEW', 'SHORTLISTED', 'REJECTED', 'HIRED'];

const OPEN_MESSAGES: readonly ContactStatus[] = ['NEW', 'IN_PROGRESS'];
const CLOSED_MESSAGES: readonly ContactStatus[] = ['RESOLVED', 'ARCHIVED'];

const receivedIn = (from: Date, to: Date) => ({ $match: { created_at: inRange(from, to) } });

/* ----------------------------- newsletter ---------------------------- */

export const signupDays = (window: AnalyticsWindow) =>
  NewsletterSubscriberModel.aggregate<CountRow>(perDay('created_at', window));

/** People who left and have not come back: joining again clears the day they left. */
export const unsubscribeDays = (window: AnalyticsWindow) =>
  NewsletterSubscriberModel.aggregate<CountRow>(perDay('unsubscribed_at', window));

export const countSubscribers = () => NewsletterSubscriberModel.countDocuments({ unsubscribed_at: null });

export const signupsBySource = async (from: Date, to: Date) =>
  countMap(await NewsletterSubscriberModel.aggregate<Tally>([receivedIn(from, to), tallyOf('$source')]));

/* ------------------------------ contact ------------------------------ */

export interface MessageDay {
  _id: PeriodDayKey;
  messages: number;
  closed: number;
  ticketed: number;
}

/** Contact messages on the day they came, how many are dealt with by now, and how many became a Support ticket. */
export const contactDays = (window: AnalyticsWindow) =>
  ContactSubmissionModel.aggregate<MessageDay>(
    perDay('created_at', window, {
      messages: { $sum: 1 },
      closed: { $sum: { $cond: [{ $in: ['$status', CLOSED_MESSAGES] }, 1, 0] } },
      ticketed: { $sum: { $cond: [{ $ifNull: ['$ticket_id', false] }, 1, 0] } },
    })
  );

export const countOpenMessages = () => ContactSubmissionModel.countDocuments({ status: { $in: OPEN_MESSAGES } });

export const messagesByStatus = async (from: Date, to: Date) =>
  countMap(await ContactSubmissionModel.aggregate<Tally>([receivedIn(from, to), tallyOf('$status')]));

/* -------------------------- job applications ------------------------- */

export const applicationDays = (window: AnalyticsWindow) =>
  JobApplicationModel.aggregate<CountRow>(perDay('created_at', window));

export const countNewApplications = () => JobApplicationModel.countDocuments({ status: 'NEW' });

export interface RoleRow {
  /** The role's title as it was when people applied. */
  _id: string;
  applications: number;
  shortlisted: number;
  hired: number;
  rejected: number;
}

const isStatus = (status: JobApplicationStatus) => ({ $sum: { $cond: [{ $eq: ['$status', status] }, 1, 0] } });

/** The roles most people applied for in the period, and where those applications stand now. */
export const topRoles = (from: Date, to: Date) =>
  JobApplicationModel.aggregate<RoleRow>([
    receivedIn(from, to),
    {
      $group: {
        _id: '$role_title',
        applications: { $sum: 1 },
        shortlisted: isStatus('SHORTLISTED'),
        hired: isStatus('HIRED'),
        rejected: isStatus('REJECTED'),
      },
    },
    { $sort: { applications: -1, _id: 1 } },
    { $limit: 10 },
  ]);

export const applicationsByStatus = async (from: Date, to: Date) =>
  countMap(await JobApplicationModel.aggregate<Tally>([receivedIn(from, to), tallyOf('$status')]));
