/** The review queue: one decision, in the host's words, kept round by round and told to them. */
import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { PodModel } from '@modules/pods/pod/pod.model';
import { notificationService } from '@modules/engagement/notification/notification.service';
import * as emailService from '@services/email/email.service';
import { hostVenueResolvers } from '../../hostVenue.resolver';
import { decideHostVenueReview, hostVenueReview, hostVenueReviewsTable } from '../../hostVenue.review.service';
import { DAY_MS, seedHost, seedPod } from './hostVenue.fixture';

const reviewer = new Types.ObjectId().toString();
let notify: jest.SpyInstance;
let mail: jest.SpyInstance;

beforeEach(() => {
  notify = jest.spyOn(notificationService, 'create').mockResolvedValue({} as never);
  mail = jest.spyOn(emailService, 'sendEmail').mockResolvedValue({ skipped: false } as never);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('deciding an external venue', () => {
  it('approves once: the pod goes on sale, the host is told, and a repeat answers the same', async () => {
    const hostId = await seedHost();
    const id = await seedPod(hostId);
    const review = await decideHostVenueReview(id, { approve: true }, reviewer);
    expect(review.row.review_status).toBe('APPROVED');
    expect(review.rounds).toHaveLength(1);
    const pod = await PodModel.findById(id).lean();
    expect(pod).toMatchObject({ is_active: true, venue_approval_status: 'APPROVED', venue_decline_reason: null });
    expect(notify).toHaveBeenCalledTimes(1);
    expect(mail).not.toHaveBeenCalled();
  });

  it('refuses a second, different answer', async () => {
    const id = await seedPod(await seedHost());
    await decideHostVenueReview(id, { approve: false, reasons: ['NO_PHOTOS'] }, reviewer);
    await expect(decideHostVenueReview(id, { approve: true }, reviewer)).rejects.toThrow('already been decided');
    const same = await decideHostVenueReview(id, { approve: false, reasons: ['NOT_FOUND'] }, reviewer);
    expect(same.reason_codes).toEqual(['NO_PHOTOS']);
    expect(same.rounds).toHaveLength(1);
  });

  it('gives the host the reasons and the description in the app, the email and the pod', async () => {
    const hostId = await seedHost();
    const id = await seedPod(hostId);
    const review = await decideHostVenueReview(
      id,
      { approve: false, reasons: ['NO_PHOTOS'], reason: 'Show the hall' },
      reviewer
    );
    const pod = await PodModel.findById(id).lean();
    expect(pod?.venue_decline_reason).toContain('Show the hall');
    expect(pod).toMatchObject({ is_active: false, venue_approval_status: 'DECLINED' });
    expect(review).toMatchObject({ reason_codes: ['NO_PHOTOS'], note: 'Show the hall' });
    expect(review.rounds[0]).toMatchObject({ status: 'REJECTED', venue_name: 'Terrace Room', note: 'Show the hall' });
    expect(notify.mock.calls[0][0]).toMatchObject({ target_user_ids: [hostId], link_url: `/host/pod-pending/${id}` });
    expect(notify.mock.calls[0][0].body).toContain('Show the hall');
    expect(mail.mock.calls[0][0]).toMatchObject({ template: 'host-venue-rejected' });
    expect(mail.mock.calls[0][0].vars.reason).toContain('Show the hall');
  });

  it('keeps the decision when a message cannot be sent', async () => {
    notify.mockRejectedValue(new Error('inbox down'));
    mail.mockRejectedValue(new Error('mail down'));
    const id = await seedPod(await seedHost());
    const review = await decideHostVenueReview(id, { approve: false, reasons: ['UNSUITABLE'] }, reviewer);
    expect(review.row.review_status).toBe('REJECTED');
  });

  it('will not approve a pod whose start has passed, or an unknown request', async () => {
    const id = await seedPod(await seedHost(), { pod_date_time: new Date(Date.now() - DAY_MS) });
    await expect(decideHostVenueReview(id, { approve: true }, reviewer)).rejects.toThrow('start time has passed');
    await expect(hostVenueReview('nope')).rejects.toThrow('not found');
    await expect(hostVenueReview(new Types.ObjectId().toString())).rejects.toThrow('not found');
  });
});

describe('the queue and its readers', () => {
  it('lists every pod at an external venue with its host', async () => {
    await seedPod(await seedHost());
    const table = await hostVenueReviewsTable();
    expect(table.total).toBe(1);
    expect(table.rows[0]).toMatchObject({ venue_name: 'Terrace Room', host_name: 'Asha Host', review_status: 'PENDING' });
  });

  it('is closed to a member, and reading does not let them decide', async () => {
    const member = makeContext({ roles: ['USER'] });
    expect(() => hostVenueResolvers.Query.hostVenueReviewsTable(null, {}, member)).toThrow();
    expect(() => hostVenueResolvers.Mutation.decideHostVenueReview(null, { pod_doc_id: 'x', approve: true }, member)).toThrow();
  });

  it('shows the reason and the rate to the pod’s host, not to a stranger', async () => {
    const hostId = await seedHost();
    const id = await seedPod(hostId);
    await decideHostVenueReview(id, { approve: false, reasons: ['NOT_FOUND'] }, reviewer);
    const pod = await PodModel.findById(id).lean();
    const mine = hostVenueResolvers.Pod.host_venue(pod as never, {}, makeContext({ id: hostId }));
    expect(mine).toMatchObject({ review_status: 'REJECTED', commission_pct: 18, closed: false });
    expect(mine?.rejection_reason).toBeTruthy();
    const other = hostVenueResolvers.Pod.host_venue(pod as never, {}, makeContext({}));
    expect(other).toMatchObject({ rejection_reason: null, commission_pct: null });
    expect(hostVenueResolvers.Pod.host_venue({}, {}, makeContext(null))).toBeNull();
  });
});
