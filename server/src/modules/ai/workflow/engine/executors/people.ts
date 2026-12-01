import { UserModel } from '@modules/access/user/user.model';
import { asText, renderString } from '../../graph/values';
import { emailPeople, notifyInApp, workflowUrl } from '../../services/notify';
import { WORKFLOW_ROLES, WorkflowStepError } from '../../workflow.constants';
import { awaitApproval } from '../approvalGate';
import type { StepContext, StepOutcome } from '../context';

/** The steps that reach a person inside Duncit. */

export async function approval({ ctx, node, key, config, vars }: StepContext): Promise<StepOutcome> {
  if (ctx.run.mode === 'TEST') return { exit: 'approved', output: { approved: true, skipped_in_test: true }, record: { simulated: true } };
  const answer = await awaitApproval(ctx, {
    key,
    nodeId: node.id,
    kind: 'STEP',
    title: renderString(config.title, vars),
    message: renderString(config.message, vars),
    hours: Number(config.expires_hours) || undefined,
  });
  const approved = answer.status === 'APPROVED';
  return {
    exit: approved ? 'approved' : 'rejected',
    output: { approved, status: answer.status, note: answer.note, decided_by: answer.decided_by },
    record: { approval_id: String(answer._id) },
  };
}

/** Staff only: a workflow's notice never becomes a way to write to members. */
async function staffIds(emails: readonly string[]): Promise<string[]> {
  const rows = await UserModel.find({ 'auth.email': { $in: emails.map((email) => email.toLowerCase()) }, 'metadata.status': 'ACTIVE' })
    .select('metadata.role_keys')
    .lean<{ _id: unknown; metadata?: { role_keys?: string[] } }[]>();
  return rows.filter((row) => (row.metadata?.role_keys ?? []).some((role) => WORKFLOW_ROLES.includes(role) || role.endsWith('_MANAGER'))).map((row) => String(row._id));
}

export async function notify({ ctx, config, vars }: StepContext): Promise<StepOutcome> {
  const notice = { title: renderString(config.title, vars), body: renderString(config.body, vars), link: workflowUrl(`/runs/${ctx.runId}`) };
  if (ctx.run.mode === 'TEST') return { exit: 'next', output: { simulated: true, ...notice }, record: { simulated: true } };
  const emails = Array.isArray(config.to) ? config.to.map(asText).map((email) => email.trim()).filter(Boolean) : [];
  const ids = emails.length ? await staffIds(emails) : [ctx.workflow.owner_id];
  if (!ids.length) throw new WorkflowStepError('NO_RECIPIENT', 'None of these addresses belongs to a Duncit staff account.');
  const channel = asText(config.channel) || 'IN_APP';
  const inApp = channel === 'EMAIL' ? false : await notifyInApp(ids, notice);
  const emailed = channel === 'IN_APP' ? 0 : await emailPeople(ids, notice);
  if (!inApp && emailed === 0) throw new WorkflowStepError('NOT_SENT', 'The message could not be sent.', true);
  return { exit: 'next', output: { recipients: ids.length, in_app: inApp, emailed } };
}
