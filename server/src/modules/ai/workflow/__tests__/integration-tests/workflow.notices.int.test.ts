/**
 * Who a workflow tells, and how: the notices themselves, against real people.
 * A notice that fails never changes a run.
 */
import { UserModel } from '@modules/access/user/user.model';
import type { IWorkflowApproval } from '../../models/workflowControl.model';
import type { IWorkflowRun } from '../../models/workflowRun.model';
import { emailPeople, notifyApproval, notifyEmail, notifyFailure, notifyInApp } from '../../services/notify';
import { manager } from './workflow.testkit';

const mockCreate = jest.fn();
const mockSend = jest.fn();

jest.mock('@modules/engagement/notification/notification.service', () => ({ notificationService: { create: (...args: unknown[]) => mockCreate(...args) } }));
jest.mock('@services/email/email.service', () => ({ sendEmail: (...args: unknown[]) => mockSend(...args) }));
jest.mock('@config/queue', () => ({ enqueue: async () => true, startWorker: jest.fn() }));

const notice = { title: 'T'.repeat(200), body: 'B'.repeat(900), link: 'https://workflows.duncit.com/runs/r1' };
const approval = (over: Partial<IWorkflowApproval> = {}) => ({ _id: 'a1', title: 'Save 7 drafts?', workflow_name: 'Weekly plan', message: 'Seven posts', ...over }) as unknown as IWorkflowApproval;

beforeEach(() => {
  mockCreate.mockReset().mockResolvedValue({});
  mockSend.mockReset().mockResolvedValue({ ok: true });
});

describe('in the app', () => {
  it('reaches the people named, cut to what a notification holds', async () => {
    expect(await notifyInApp(['u1', 'u2'], notice)).toBe(true);
    expect(mockCreate).toHaveBeenCalledWith({ scope: 'USER', target_user_ids: ['u1', 'u2'], title: 'T'.repeat(120), body: 'B'.repeat(500), link_url: notice.link, silent: false });
  });

  it('says no for nobody, and when it could not be sent', async () => {
    expect(await notifyInApp([], notice)).toBe(false);
    expect(mockCreate).not.toHaveBeenCalled();
    mockCreate.mockRejectedValue(new Error('down'));
    expect(await notifyInApp(['u1'], notice)).toBe(false);
  });
});

describe('by email', () => {
  it('writes to each person by name, with the link, and nothing a person typed runs as HTML', async () => {
    const someone = await manager();
    expect(await emailPeople([someone.id], { title: 'A <b>bold</b> plan', body: 'Ready', link: 'https://x' })).toBe(1);
    expect(mockSend).toHaveBeenCalledWith({
      to: someone.email,
      subject: 'A <b>bold</b> plan',
      template: 'automation-message',
      category: 'notification',
      vars: { name: 'Asha', heading: 'A &lt;b&gt;bold&lt;/b&gt; plan', body: 'Ready\n\nhttps://x' },
    });
  });

  it('counts only what went out, and leaves a person without an address alone', async () => {
    const [one, two] = [await manager(), await manager()];
    await UserModel.collection.updateOne({ 'auth.email': two.email }, { $unset: { 'auth.email': '' } });
    expect(await emailPeople([one.id, two.id], { title: 'T', body: 'B', link: '' })).toBe(1);
    mockSend.mockRejectedValue(new Error('no template'));
    expect(await notifyEmail([{ email: 'a@duncit.test', name: 'A' }], { title: 'T', body: 'B', link: '' })).toBe(0);
  });
});

describe('an approval', () => {
  it('is told to everybody who can answer, and emailed only when the settings say so', async () => {
    const answerer = await manager(['WORKFLOWS_MANAGER']);
    const other = await manager(['CRM_MANAGER']);
    await notifyApproval(approval(), { notify_approvals_email: false });
    const told = mockCreate.mock.calls[0][0] as { target_user_ids: string[]; title: string; body: string };
    expect(told.title).toBe('Approval needed: Save 7 drafts?');
    expect(told.body).toBe('Weekly plan is waiting for a decision. Seven posts');
    expect(told.target_user_ids).toContain(answerer.id);
    expect(told.target_user_ids).not.toContain(other.id);
    expect(mockSend).not.toHaveBeenCalled();
    await notifyApproval(approval({ message: '' }), { notify_approvals_email: true });
    expect((mockCreate.mock.calls[1][0] as { body: string }).body).toBe('Weekly plan is waiting for a decision.');
    expect(mockSend.mock.calls.map(([mail]) => (mail as { to: string }).to)).toContain(answerer.email);
  });

  it('never stops a run because people could not be read', async () => {
    const find = jest.spyOn(UserModel, 'find').mockImplementation(() => {
      throw new Error('database away');
    });
    await expect(notifyApproval(approval(), { notify_approvals_email: true })).resolves.toBeUndefined();
    find.mockRestore();
  });
});

describe('a failure', () => {
  it('is told to the owner, with the reason or that it failed', async () => {
    const run = (error_message: string) => ({ _id: 'r1', workflow_name: 'Weekly plan', error_message }) as unknown as IWorkflowRun;
    await notifyFailure(run('The post was refused'), 'owner');
    await notifyFailure(run(''), 'owner');
    expect(mockCreate.mock.calls.map(([sent]) => [sent.target_user_ids, sent.title, sent.body])).toEqual([
      [['owner'], 'Workflow failed: Weekly plan', 'The post was refused'],
      [['owner'], 'Workflow failed: Weekly plan', 'The run failed.'],
    ]);
  });
});
