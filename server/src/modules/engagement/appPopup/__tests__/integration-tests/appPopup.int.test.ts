jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));

import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { makeContext } from '@test/harness';
import { UserModel } from '@modules/access/user/user.model';
import { audienceListService } from '@modules/crm/marketing/audienceList.service';
import { AppPopupModel, AppPopupSeenModel, type AppPopupClientPlatform } from '../../appPopup.model';
import { appPopupResolvers } from '../../appPopup.resolver';
import { appPopupService, type AppPopupInput } from '../../appPopup.service';

/**
 * Popups made on their own, from the console's App Popups page: what is stored,
 * who is given one and when, and that closing it is for good. A popup a campaign
 * shows is app.live's.
 */

const DAY = 86_400_000;
const at = (days: number) => new Date(Date.now() + days * DAY).toISOString();

const input = (over: Partial<AppPopupInput> = {}): AppPopupInput => ({
  name: 'Diwali offer',
  image_url: 'https://ik.imagekit.io/duncit/diwali.jpg',
  start_at: at(-1),
  end_at: at(1),
  ...over,
});

const marketer = () => makeContext({ roles: ['MARKETING_MANAGER'] });
const { createAppPopup, updateAppPopup, deleteAppPopup, dismissAppPopup } = appPopupResolvers.Mutation;
const { appPopupsTable, activeAppPopup } = appPopupResolvers.Query;

const seen = (userId: string, platform: AppPopupClientPlatform = 'ANDROID') => appPopupService.activeFor(userId, platform).then((popup) => popup?.name ?? null);
const someone = () => String(new Types.ObjectId());

describe('what is stored', () => {
  it('keeps what was typed, trimmed, and what is usual for the rest', async () => {
    const ctx = marketer();
    const popup = await createAppPopup({}, { input: input({ name: ' Diwali ', image_url: ' https://x.test/a.jpg ', cta_label: ' Go ', cta_url: ' /earn ' }) }, ctx);
    expect(popup).toMatchObject({
      name: 'Diwali',
      image_url: 'https://x.test/a.jpg',
      enabled: true,
      platform: 'BOTH',
      close_button_enabled: true,
      cta_label: 'Go',
      cta_url: '/earn',
      audience_type: 'ALL_USERS',
      audience_list_id: null,
      campaign_id: null,
    });
    expect(String((await AppPopupModel.findOne().lean())?.created_by)).toBe(ctx.user?.id);
    expect((await appPopupService.create(input(), 'not-an-id')).name).toBe('Diwali offer');
  });

  it.each([
    [{ name: '  ' }, 'Name is required'],
    [{ image_url: ' ' }, 'Popup image is required'],
    [{ start_at: 'soon' }, 'Start date is not a valid date'],
    [{ end_at: 'later' }, 'End date is not a valid date'],
    [{ start_at: at(2), end_at: at(1) }, 'End date must be after the start date'],
    [{ audience_type: 'AUDIENCE_LIST' as const }, 'Pick an audience list'],
    [{ cta_url: '/earn' }, 'A CTA link needs a button label'],
  ])('refuses %j', async (over, message) => {
    await expect(appPopupService.create(input(over))).rejects.toMatchObject({ message, extensions: { code: 'BAD_USER_INPUT' } });
    expect(await AppPopupModel.countDocuments()).toBe(0);
  });

  it('is changed, and forgets the list when it is for everybody again', async () => {
    const list = someone();
    const popup = await appPopupService.create(input({ audience_type: 'AUDIENCE_LIST', audience_list_id: list, enabled: false, platform: 'IOS', close_button_enabled: false }));
    expect(popup).toMatchObject({ audience_type: 'AUDIENCE_LIST', audience_list_id: list, enabled: false, platform: 'IOS', close_button_enabled: false });
    expect(await updateAppPopup({}, { id: popup.id, input: input({ name: 'Other' }) }, marketer())).toMatchObject({ id: popup.id, name: 'Other', audience_type: 'ALL_USERS', audience_list_id: null });
  });

  it('is listed, newest first, and deleted', async () => {
    const first = await appPopupService.create(input({ name: 'First' }));
    await appPopupService.create(input({ name: 'Second' }));
    expect((await appPopupsTable({}, {}, marketer())).rows.map((row) => row.name)).toEqual(['Second', 'First']);
    expect((await appPopupsTable({}, { query: { search: 'fir' } }, marketer())).total).toBe(1);
    expect(await deleteAppPopup({}, { id: first.id }, marketer())).toBe(true);
    expect((await appPopupsTable({}, {}, marketer())).total).toBe(1);
  });

  it('is not found when there is none', async () => {
    const missing = someone();
    for (const id of ['x', missing]) {
      await expect(appPopupService.update(id, input())).rejects.toMatchObject({ message: 'Popup not found', extensions: { code: 'NOT_FOUND' } });
      await expect(appPopupService.remove(id)).rejects.toThrow('Popup not found');
    }
    await expect(appPopupService.markSeen(missing, 'x')).rejects.toThrow('Popup not found');
  });

  it('is the Marketing console’s to change', async () => {
    const user = makeContext({ roles: ['USER'] });
    const calls: ((ctx: GraphQLContext) => Promise<unknown>)[] = [
      (ctx) => createAppPopup({}, { input: input() }, ctx),
      (ctx) => updateAppPopup({}, { id: 'x', input: input() }, ctx),
      (ctx) => deleteAppPopup({}, { id: 'x' }, ctx),
      (ctx) => appPopupsTable({}, {}, ctx),
    ];
    for (const call of calls) {
      await expect(call(user)).rejects.toThrow('Access Denied');
      await expect(call(makeContext(null))).rejects.toThrow('Not authenticated');
    }
    await expect(activeAppPopup({}, { platform: 'WEB' }, makeContext(null))).rejects.toThrow('Not authenticated');
    await expect(dismissAppPopup({}, { id: 'x' }, makeContext(null))).rejects.toThrow('Not authenticated');
  });
});

describe('who is given one', () => {
  it('anybody signed in, while it is on and its window is open', async () => {
    const user = someone();
    await appPopupService.create(input({ name: 'Off', enabled: false }));
    await appPopupService.create(input({ name: 'Over', start_at: at(-3), end_at: at(-2) }));
    await appPopupService.create(input({ name: 'Not yet', start_at: at(1), end_at: at(2) }));
    expect(await seen(user)).toBeNull();
    await appPopupService.create(input({ name: 'On' }));
    expect(await seen(user)).toBe('On');
    expect(await seen('not-an-id')).toBeNull();
  });

  it('on the builds it was made for', async () => {
    const user = someone();
    await appPopupService.create(input({ name: 'For Android', platform: 'ANDROID' }));
    expect(await seen(user, 'ANDROID')).toBe('For Android');
    expect(await seen(user, 'IOS')).toBeNull();
    expect(await seen(user, 'WEB')).toBeNull();
    await appPopupService.create(input({ name: 'For all' }));
    expect(await seen(user, 'WEB')).toBe('For all');
  });

  it('whoever matches its list now, and nobody once the list is gone', async () => {
    const asha = await UserModel.create({ auth: { email: 'asha@x.com' }, profile: { first_name: 'Asha', city: 'Pune' }, metadata: { status: 'ACTIVE', role_keys: ['USER'] } });
    const list = await audienceListService.create({ name: 'Pune', owner: 'Asha', filters: [{ field: 'city', op: 'eq', value: 'Pune' }] });
    await appPopupService.create(input({ name: 'For Pune', audience_type: 'AUDIENCE_LIST', audience_list_id: list.id }));
    expect(await seen(String(asha._id))).toBe('For Pune');
    expect(await seen(someone())).toBeNull();
    await audienceListService.remove(list.id);
    expect(await seen(String(asha._id))).toBeNull();
    await AppPopupModel.updateMany({}, { $set: { audience_list_id: null } });
    expect(await seen(String(asha._id))).toBeNull();
  });

  it('once: closing it, twice or from two phones, is for good', async () => {
    const ctx = makeContext({});
    const popup = await appPopupService.create(input());
    expect(await activeAppPopup({}, { platform: 'IOS' }, ctx)).toMatchObject({ id: popup.id });
    expect(await dismissAppPopup({}, { id: popup.id }, ctx)).toBe(true);
    expect(await dismissAppPopup({}, { id: popup.id }, ctx)).toBe(true);
    expect(await activeAppPopup({}, { platform: 'ANDROID' }, ctx)).toBeNull();
    expect(await AppPopupSeenModel.countDocuments()).toBe(1);
    // Closing one that is gone is closing it.
    expect(await appPopupService.markSeen(someone(), someone())).toBe(true);
  });
});
