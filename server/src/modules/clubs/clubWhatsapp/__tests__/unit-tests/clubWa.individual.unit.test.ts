import { Types } from 'mongoose';

const notifyEach = jest.fn();
const loadNotifyRecipients = jest.fn();
const clubFind = jest.fn();
const podFind = jest.fn();
const warn = jest.fn();

jest.mock('@services/notify/notify.service', () => ({ notifyEach: (...args: unknown[]) => notifyEach(...args) }));
jest.mock('@services/notify/notify.recipients', () => ({
  loadNotifyRecipients: (...args: unknown[]) => loadNotifyRecipients(...args),
  recipientName: (user?: { first_name?: string } | null) => user?.first_name || 'there',
}));
jest.mock('@config/url-configs', () => ({ getUrlConfigs: async () => ({ mwebUrl: 'https://mweb.duncit.com/' }) }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: (...args: unknown[]) => warn(...args) } } }));
jest.mock('@modules/clubs/club/club.model', () => ({
  ClubModel: { findById: (id: unknown) => ({ select: () => ({ lean: () => clubFind(id) }) }) },
}));
jest.mock('@modules/pods/pod/pod.model', () => ({
  PodModel: { findById: (id: unknown) => ({ setOptions: () => ({ select: () => ({ lean: () => podFind(id) }) }) }) },
}));
jest.mock('@modules/pods/pod/pod.service', () => ({
  loadPodClubSlugMap: async () => new Map([['c1', 'lucknow-sketchers']]),
  podNotificationLink: (pod: { club_id?: string; pod_id?: string }, slugs: Map<string, string>) =>
    pod.club_id && slugs.get(pod.club_id) ? `/club/${slugs.get(pod.club_id)}/pod/${pod.pod_id}` : null,
}));
jest.mock('@utils/app-time', () => ({ appDate: () => '25 Aug 2026' }));

import { sendBackoutConfirmed, sendClubWelcome } from '../../clubWa.individual';

const userId = new Types.ObjectId().toString();
const clubId = new Types.ObjectId().toString();
const podId = new Types.ObjectId().toString();
const user = { _id: userId, first_name: 'Asha' };
const banner = 'https://ik.imagekit.io/duncit/walk.jpg';

beforeEach(() => {
  jest.clearAllMocks();
  loadNotifyRecipients.mockResolvedValue(new Map([[userId, user]]));
  clubFind.mockResolvedValue({ club_id: 'lucknow-sketchers', club_name: 'Lucknow Sketchers' });
  podFind.mockResolvedValue({ pod_id: 'sunday-walk', pod_title: 'Sunday Sketch Walk', pod_date_time: new Date(), club_id: 'c1', pod_images_and_videos: [{ url: banner, type: 'IMAGE' }] });
});

describe('sendClubWelcome', () => {
  it('welcomes the new follower with the club name and its link, keyed on the follow', async () => {
    await sendClubWelcome(userId, clubId, 'club-follow:f1');
    expect(notifyEach).toHaveBeenCalledWith([
      { event: 'USER_CLUB_WELCOME', entityId: 'club-follow:f1', user, name: 'Asha', params: ['Asha', 'Lucknow Sketchers', 'https://mweb.duncit.com/club/lucknow-sketchers'] },
    ]);
  });

  it('sends nothing for a bad id, an unknown person or a club that is gone', async () => {
    await sendClubWelcome('nope', clubId, 'k');
    await sendClubWelcome(userId, 'nope', 'k');
    loadNotifyRecipients.mockResolvedValueOnce(new Map());
    await sendClubWelcome(userId, clubId, 'k');
    clubFind.mockResolvedValueOnce(null);
    await sendClubWelcome(userId, clubId, 'k');
    expect(notifyEach).not.toHaveBeenCalled();
  });

  it('logs a failure instead of throwing into the follow', async () => {
    notifyEach.mockRejectedValueOnce(new Error('queue down'));
    await expect(sendClubWelcome(userId, clubId, 'k')).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith('clubWa.individual', 'sendClubWelcome', { error: expect.any(Error) });
  });
});

describe('sendBackoutConfirmed', () => {
  it('tells the person their spot is released, with the pod, its date, link and banner', async () => {
    await sendBackoutConfirmed(userId, podId, 'backout:m1:0:b1');
    expect(notifyEach).toHaveBeenCalledWith([
      expect.objectContaining({
        event: 'USER_BACKOUT_CONFIRMED',
        entityId: 'backout:m1:0:b1',
        user,
        name: 'Asha',
        params: ['Asha', 'Sunday Sketch Walk', '25 Aug 2026', 'https://mweb.duncit.com/club/lucknow-sketchers/pod/sunday-walk'],
      }),
    ]);
    expect(notifyEach.mock.calls[0][0][0].assets.IMAGE).toEqual(expect.objectContaining({ url: banner }));
  });

  it('falls back to the site when the pod has no club page', async () => {
    podFind.mockResolvedValueOnce({ pod_id: 'p', pod_title: 'Walk', pod_date_time: new Date(), club_id: null, pod_images_and_videos: [] });
    await sendBackoutConfirmed(userId, podId, 'k');
    expect(notifyEach.mock.calls[0][0][0].params[3]).toBe('https://mweb.duncit.com');
  });

  it('sends nothing without a person, a valid pod, or the pod itself', async () => {
    await sendBackoutConfirmed(null, podId, 'k');
    await sendBackoutConfirmed(userId, 'nope', 'k');
    loadNotifyRecipients.mockResolvedValueOnce(new Map());
    await sendBackoutConfirmed(userId, podId, 'k');
    podFind.mockResolvedValueOnce(null);
    await sendBackoutConfirmed(userId, podId, 'k');
    expect(notifyEach).not.toHaveBeenCalled();
  });

  it('logs a failure instead of throwing into the backout', async () => {
    podFind.mockRejectedValueOnce(new Error('db down'));
    await expect(sendBackoutConfirmed(userId, podId, 'k')).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith('clubWa.individual', 'sendBackoutConfirmed', { error: expect.any(Error) });
  });
});
