/**
 * Manual Instagram tasks against a real database: what a task must carry,
 * who may write, close and delete one, and how a closed task records who
 * closed it and why. Nothing here talks to Instagram.
 */
import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { UserModel } from '@modules/access/user/user.model';
import { socialInboxResolvers } from '../../social.inbox.resolver';
import { SocialManualTaskModel } from '../../social.manualTask.model';
import { isInstagramLink, manualTasks } from '../../social.manualTasks';
import { SocialAccountModel } from '../../social.model';

const Q = socialInboxResolvers.Query;
const M = socialInboxResolvers.Mutation;

const account = (over: Record<string, unknown> = {}) =>
  SocialAccountModel.create({
    provider: 'FACEBOOK',
    platform: 'INSTAGRAM',
    external_id: String(17_841_400_000_000_000 + Math.floor(Math.random() * 1e6)),
    name: 'Duncit Pune',
    access_token: 'plain-token',
    ...over,
  });

const person = (first: string) => UserModel.create({ auth: { email: `${first.toLowerCase()}.${Date.now()}@duncit.com` }, profile: { first_name: first, last_name: 'K' } });

const editorOf = (id: string) => makeContext({ id, roles: ['MARKETING_EDITOR'] });
const managerOf = (id: string) => makeContext({ id, roles: ['MARKETING_MANAGER'] });

describe('isInstagramLink', () => {
  it('takes only an https link on instagram.com', () => {
    expect(isInstagramLink('https://www.instagram.com/stories/duncit/123/')).toBe(true);
    expect(isInstagramLink('https://instagram.com/p/abc/')).toBe(true);
    expect(isInstagramLink('http://instagram.com/p/abc/')).toBe(false);
    expect(isInstagramLink('https://instagram.com.evil.test/p/abc/')).toBe(false);
    expect(isInstagramLink('javascript:alert(1)')).toBe(false);
    expect(isInstagramLink('not a link')).toBe(false);
  });
});

describe('writing a task', () => {
  it('keeps what to do, on which account, with who wrote it, and lists it newest first', async () => {
    const ig = await account();
    const asha = await person('Asha');
    const first = await M.createSocialManualTask(
      undefined,
      { input: { account_id: String(ig._id), action: 'ADD_TO_HIGHLIGHT', highlight: ' Workshops ', permalink: 'https://www.instagram.com/stories/duncit/1/', instructions: null } },
      editorOf(String(asha._id))
    );
    expect(first).toMatchObject({
      account_id: String(ig._id),
      account_name: 'Duncit Pune',
      action: 'ADD_TO_HIGHLIGHT',
      highlight: 'Workshops',
      permalink: 'https://www.instagram.com/stories/duncit/1/',
      instructions: '',
      status: 'OPEN',
      created_by_name: 'Asha K',
      closed_by_name: '',
      closed_at: null,
      note: '',
    });
    expect(first.created_at).toEqual(expect.any(String));
    await M.createSocialManualTask(undefined, { input: { account_id: String(ig._id), action: 'OTHER', instructions: 'Pin the welcome reel' } }, editorOf(String(asha._id)));
    const page = await Q.socialManualTasksTable(undefined, {}, editorOf(String(asha._id)));
    expect(page.total).toBe(2);
    expect(page.rows.map((row) => row.action)).toEqual(['OTHER', 'ADD_TO_HIGHLIGHT']);
  });

  it.each([
    [{ action: 'CREATE_HIGHLIGHT' }, 'highlight: name the Highlight'],
    [{ action: 'OTHER' }, 'instructions: say what has to be done'],
    [{ action: 'CHANGE_HIGHLIGHT_COVER', highlight: 'Events', permalink: 'https://example.com/x' }, 'permalink: paste a link'],
    [{ action: 'ADD_TO_HIGHLIGHT', highlight: 'h'.repeat(51) }, 'highlight:'],
    [{ action: 'PIN_POST', highlight: 'x' }, 'action:'],
  ])('refuses %p', async (over, message) => {
    const ig = await account();
    await expect(manualTasks.create({ account_id: String(ig._id), ...over }, new Types.ObjectId().toHexString())).rejects.toThrow(message);
  });

  it('refuses a field it does not know, and an account that is not one of our Instagram accounts', async () => {
    const ig = await account();
    const page = await account({ platform: 'FACEBOOK' });
    const user = new Types.ObjectId().toHexString();
    await expect(manualTasks.create({ account_id: String(ig._id), action: 'OTHER', instructions: 'x', assignee: 'me' }, user)).rejects.toThrow('task:');
    for (const id of [String(page._id), new Types.ObjectId().toHexString(), 'nope']) {
      await expect(manualTasks.create({ account_id: id, action: 'OTHER', instructions: 'x' }, user)).rejects.toThrow('account_id: pick one');
    }
    expect(await SocialManualTaskModel.countDocuments()).toBe(0);
  });
});

describe('closing a task', () => {
  it('marks it done with who, when and the note, and reopening clears them', async () => {
    const ig = await account();
    const asha = await person('Asha');
    const ravi = await person('Ravi');
    const task = await manualTasks.create({ account_id: String(ig._id), action: 'CREATE_HIGHLIGHT', highlight: 'Events' }, String(asha._id));
    const done = await M.setSocialManualTaskStatus(undefined, { id: task.id, status: 'DONE', note: '  Made it with the June cover ' }, editorOf(String(ravi._id)));
    expect(done).toMatchObject({ status: 'DONE', closed_by_name: 'Ravi K', note: 'Made it with the June cover', created_by_name: 'Asha K' });
    expect(done.closed_at).toEqual(expect.any(String));
    const skipped = await manualTasks.setStatus(task.id, 'SKIPPED', null, String(ravi._id));
    expect(skipped).toMatchObject({ status: 'SKIPPED', note: '' });
    const reopened = await manualTasks.setStatus(task.id, 'OPEN', 'ignored', String(ravi._id));
    expect(reopened).toMatchObject({ status: 'OPEN', closed_by_name: '', closed_at: null, note: '' });
  });

  it('refuses an overlong note and a task that is not there', async () => {
    const ig = await account();
    const user = new Types.ObjectId().toHexString();
    const task = await manualTasks.create({ account_id: String(ig._id), action: 'OTHER', instructions: 'x' }, user);
    await expect(manualTasks.setStatus(task.id, 'DONE', 'n'.repeat(501), user)).rejects.toThrow('note: keep it to 500 characters');
    await expect(manualTasks.setStatus(new Types.ObjectId().toHexString(), 'DONE', null, user)).rejects.toThrow('Task not found');
    await expect(manualTasks.setStatus('nope', 'DONE', null, user)).rejects.toThrow('Task not found');
  });

  it('shows empty names for people and an account that are gone', async () => {
    const ig = await account();
    const gone = new Types.ObjectId().toHexString();
    const task = await manualTasks.create({ account_id: String(ig._id), action: 'OTHER', instructions: 'x' }, gone);
    await manualTasks.setStatus(task.id, 'DONE', null, gone);
    await SocialAccountModel.deleteOne({ _id: ig._id });
    const [row] = (await manualTasks.table(null)).rows;
    expect(row).toMatchObject({ account_name: '', created_by_name: '', closed_by_name: '' });
  });
});

describe('deleting a task', () => {
  it('is a manager’s, and removes it', async () => {
    const ig = await account();
    const user = new Types.ObjectId().toHexString();
    const task = await manualTasks.create({ account_id: String(ig._id), action: 'OTHER', instructions: 'x' }, user);
    expect(() => M.deleteSocialManualTask(undefined, { id: task.id }, editorOf(user))).toThrow();
    await expect(M.deleteSocialManualTask(undefined, { id: task.id }, managerOf(user))).resolves.toBe(true);
    expect(await SocialManualTaskModel.countDocuments()).toBe(0);
    await expect(manualTasks.remove(task.id)).rejects.toThrow('Task not found');
  });
});

describe('who may see and work them', () => {
  it('is the marketing team only', () => {
    const outsider = makeContext({ roles: ['CLUB_ADMIN'] });
    expect(() => Q.socialManualTasksTable(undefined, {}, outsider)).toThrow();
    expect(() => M.createSocialManualTask(undefined, { input: {} }, outsider)).toThrow();
    expect(() => M.setSocialManualTaskStatus(undefined, { id: 'x', status: 'DONE' }, outsider)).toThrow();
  });
});
