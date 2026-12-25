/**
 * What a person has to hear about without opening a console: the bot could not
 * record their meeting (one mail per failure), and the notetaker's Google
 * account needs signing in again (one mail until it is signed in).
 */
import type { Types } from 'mongoose';
import { getUrlConfigs } from '@config/url-configs';
import { UserModel } from '@modules/access/user/user.model';
import { trimTrailingSlash } from '@modules/platform/mailAutomation/gmail.oauth';
import { logs } from '@observability/log';
import { sendHtmlEmail } from '@services/email/email.service';
import { escapeHtml } from '@utils/html';
import { appDateTime } from '@utils/app-time';
import { CONSOLE_URL_KEY } from './notetaker.constants';
import { NotetakerMeetingModel, type LeanNotetakerMeeting } from './notetaker.model';
import { NotetakerSettingsModel, type NotetakerSettingsValues } from './notetakerSettings.model';
import { meetingWorker, type WorkerLogin } from './notetaker.worker.client';
import { event } from './notetaker.events';

const LOGIN_CHECK_LEAD_MS = 10 * 60_000;

const paragraph = (text: string) => `<p>${escapeHtml(text)}</p>`;

async function send(to: string | string[], subject: string, lines: readonly string[]): Promise<void> {
  const res = await sendHtmlEmail({ to, subject, html: lines.map(paragraph).join(''), category: 'notification', source_detail: 'notetaker' });
  if (res.skipped) logs.server.warn('notetaker', 'alert-not-sent', { reason: res.reason });
}

async function mailOwner(meeting: LeanNotetakerMeeting): Promise<void> {
  const owner = await UserModel.findById(meeting.owner_id).select('email').lean<{ email?: string }>();
  if (!owner?.email) {
    logs.server.warn('notetaker', 'alert-no-address', { meeting_id: String(meeting._id) });
    return;
  }
  const urls = await getUrlConfigs();
  await send(owner.email, `The note taker could not record “${meeting.title}”`, [
    `Meeting: ${meeting.title}`,
    `Time: ${appDateTime(meeting.scheduled_at ?? meeting.created_at)}`,
    `Why: ${meeting.failure_reason}`,
    `Open it to try again: ${trimTrailingSlash(urls[CONSOLE_URL_KEY[meeting.source]])}/notetaker`,
  ]);
}

/** Tell the owner, once per failure, why their meeting was not recorded. Never throws: the clock goes on. */
export async function alertFailure(meetingId: Types.ObjectId): Promise<void> {
  try {
    const claimed = await NotetakerMeetingModel.findOneAndUpdate(
      { _id: meetingId, failure_alerted_at: null },
      { $set: { failure_alerted_at: new Date() }, $push: { events: event('ALERTED', 'system', 'The owner was emailed why.') } },
      { new: true }
    ).lean<LeanNotetakerMeeting>();
    if (claimed) await mailOwner(claimed);
  } catch (error) {
    logs.server.error('notetaker', 'alert', { error, meeting_id: String(meetingId) });
  }
}

/** A meeting is about to start: have the worker look at the sign-in while there is still time to fix it. */
export async function checkLoginBeforeMeetings(now = new Date()): Promise<void> {
  const soon = await NotetakerMeetingModel.find({
    status: { $in: ['SCHEDULED', 'QUEUED'] },
    auto_join: true,
    login_checked_at: null,
    scheduled_at: { $gt: now, $lte: new Date(now.getTime() + LOGIN_CHECK_LEAD_MS) },
  })
    .select('_id')
    .lean();
  if (!soon.length) return;
  await NotetakerMeetingModel.updateMany({ _id: { $in: soon.map((m) => m._id) } }, { $set: { login_checked_at: now } }, { timestamps: false });
  // Not waited for: opening Google takes a while, and the live meetings are followed by the same clock.
  meetingWorker.checkLogin().catch((error: unknown) => logs.server.warn('notetaker', 'login-check', { error }));
}

async function loginRecipients(settings: Pick<NotetakerSettingsValues, 'alert_email'>): Promise<string[]> {
  if (settings.alert_email) return [settings.alert_email];
  const admins = await UserModel.find({ 'metadata.role_keys': 'SUPER_ADMIN' }).select('email').lean<{ email?: string }[]>();
  return admins.flatMap((admin) => (admin.email ? [admin.email] : []));
}

const LOGIN_PROBLEMS: Partial<Record<WorkerLogin['state'], string>> = {
  LOGIN_REQUIRED: 'The notetaker’s Google account is signed out.',
  VERIFICATION_REQUIRED: 'Google is asking the notetaker’s account for a verification. The notetaker never answers one.',
};

/** One mail when the worker reports the sign-in is gone, and none again until it has been signed in. */
export async function watchLogin(settings: Pick<NotetakerSettingsValues, 'alert_email'>): Promise<void> {
  // A worker from before the sign-in check, or one that is down, has nothing to say.
  const login = await meetingWorker.login().catch(() => null);
  if (!login) return;
  if (login.state === 'SIGNED_IN') {
    await NotetakerSettingsModel.updateOne({ key: 'default', login_alerted_at: { $ne: null } }, { $set: { login_alerted_at: null } }, { timestamps: false });
    return;
  }
  const problem = LOGIN_PROBLEMS[login.state];
  if (!problem) return;
  const claim = await NotetakerSettingsModel.updateOne({ key: 'default', login_alerted_at: null }, { $set: { login_alerted_at: new Date() } }, { timestamps: false });
  if (!claim.modifiedCount) return;
  const to = await loginRecipients(settings);
  const urls = await getUrlConfigs();
  await send(to, 'The Duncit note taker needs to be signed in to Google again', [
    problem,
    'A person has to sign it in on the server (see the meeting worker’s README, “The Google sign-in”).',
    `Status: ${trimTrailingSlash(urls.techUrl)}/notetaker`,
  ]);
}
