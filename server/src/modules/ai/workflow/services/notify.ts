import { logs } from '@observability/log';
import { UserModel } from '@modules/access/user/user.model';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { roleHolderIds } from '@modules/hr/hr.notify';
import { consoleUrl } from '@modules/platform/portalMode/portalMode.links';
import { sendEmail } from '@services/email/email.service';
import { escapeHtml } from '@utils/html';
import type { IWorkflowApproval } from '../models/workflowControl.model';
import type { IWorkflowRun } from '../models/workflowRun.model';
import { WORKFLOW_ROLES, WORKFLOWS_PORTAL_KEY } from '../workflow.constants';
import type { WorkflowSettings } from './settings.service';

/** Who a workflow tells, and how. Nothing here throws: a notice that fails never changes a run. */

/** The general-purpose template an automation sends (AI › Automation), owned by the Communications portal. */
const TEMPLATE = 'automation-message';

export interface Notice {
  title: string;
  body: string;
  link: string;
}

export const workflowUrl = (path: string): string => consoleUrl(WORKFLOWS_PORTAL_KEY, path) ?? path;

interface Person {
  _id: unknown;
  auth?: { email?: string | null };
  profile?: { first_name?: string | null };
}

const people = (ids: readonly string[]): Promise<Person[]> => UserModel.find({ _id: { $in: [...ids] } }).select('auth.email profile.first_name').lean<Person[]>();

export async function notifyInApp(ids: readonly string[], notice: Notice): Promise<boolean> {
  if (!ids.length) return false;
  try {
    await notificationService.create({ scope: 'USER', target_user_ids: [...ids], title: notice.title.slice(0, 120), body: notice.body.slice(0, 500), link_url: notice.link, silent: false });
    return true;
  } catch (error) {
    logs.server.warn('workflow', 'notify.inApp', { error, recipients: ids.length });
    return false;
  }
}

export async function notifyEmail(to: ReadonlyArray<{ email: string; name: string }>, notice: Notice): Promise<number> {
  const body = notice.link ? `${notice.body}\n\n${notice.link}` : notice.body;
  const results = await Promise.all(
    to.map(({ email, name }) =>
      sendEmail({ to: email, subject: notice.title, template: TEMPLATE, category: 'notification', vars: { name: escapeHtml(name), heading: escapeHtml(notice.title), body: escapeHtml(body) } }).catch((error: unknown) => {
        logs.server.warn('workflow', 'notify.email', { error, template: TEMPLATE });
        return null;
      })
    )
  );
  return results.filter((result) => result !== null).length;
}

export async function emailPeople(ids: readonly string[], notice: Notice): Promise<number> {
  const rows = await people(ids);
  return notifyEmail(
    rows.flatMap((row) => (row.auth?.email ? [{ email: row.auth.email, name: row.profile?.first_name ?? '' }] : [])),
    notice
  );
}

export async function notifyApproval(approval: IWorkflowApproval, settings: Pick<WorkflowSettings, 'notify_approvals_email'>): Promise<void> {
  const notice: Notice = {
    title: `Approval needed: ${approval.title}`,
    body: `${approval.workflow_name} is waiting for a decision.${approval.message ? ` ${approval.message.slice(0, 300)}` : ''}`,
    link: workflowUrl('/approvals'),
  };
  try {
    const ids = await roleHolderIds(WORKFLOW_ROLES);
    await notifyInApp(ids, notice);
    if (settings.notify_approvals_email) await emailPeople(ids, notice);
  } catch (error) {
    logs.server.warn('workflow', 'notify.approval', { error, approval: String(approval._id) });
  }
}

export async function notifyFailure(run: IWorkflowRun, ownerId: string): Promise<void> {
  const notice: Notice = {
    title: `Workflow failed: ${run.workflow_name}`,
    body: run.error_message || 'The run failed.',
    link: workflowUrl(`/runs/${String(run._id)}`),
  };
  await notifyInApp([ownerId], notice);
}
