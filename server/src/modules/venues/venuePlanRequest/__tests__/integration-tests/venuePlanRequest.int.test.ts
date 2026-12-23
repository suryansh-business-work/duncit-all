/**
 * Plan requests against a real database: the public form (through its
 * resolver, captcha faked) saves one row per request and tells Slack and the
 * visitor, folds a double click into the first, and never fails because the
 * email did not go; the Venues console reads, searches, filters, counts and
 * moves them. The Slack post and the email are notify.ts's own subject, so
 * here they are fakes that record what they were handed.
 */
jest.mock('@observability/log', () => ({ logs: { server: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));
jest.mock('@modules/platform/captcha/captcha.service', () => ({ assertCaptcha: jest.fn() }));
jest.mock('../../venuePlanRequest.notify', () => ({ announcePlanRequest: jest.fn(), confirmPlanRequest: jest.fn() }));

import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { logs } from '@observability/log';
import { VenuePlanRequestModel } from '../../venuePlanRequest.model';
import { announcePlanRequest, confirmPlanRequest } from '../../venuePlanRequest.notify';
import { venuePlanRequestResolvers } from '../../venuePlanRequest.resolver';
import { DUPLICATE_WINDOW_MS, venuePlanRequestService } from '../../venuePlanRequest.service';

const REQUEST = {
  plan: 'SMART',
  name: 'Asha Verma',
  email: 'Asha@BrewLab.in',
  phone_extension: '+91',
  phone_number: '9876543210',
  description: 'A 40-seat cafe in Lucknow that wants QR orders and a POS.',
};
const VISITOR = { user: null } as unknown as GraphQLContext;

beforeEach(async () => {
  jest.clearAllMocks();
  jest.mocked(confirmPlanRequest).mockResolvedValue(true);
  await VenuePlanRequestModel.deleteMany({});
});

describe('submitting from duncit.com', () => {
  it('saves the request as NEW from the website, posts it and mails the visitor', async () => {
    const result = await venuePlanRequestResolvers.Mutation.submitVenuePlanRequest(
      null,
      { input: { ...REQUEST, captcha_token: 'tok', captcha_answer: 'AB12C' } },
      VISITOR
    );
    expect(result).toEqual({ ok: true, message: null });
    const rows = await VenuePlanRequestModel.find().lean();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ ...REQUEST, email: 'asha@brewlab.in', source: 'WEBSITE', status: 'NEW', note: '' });
    const posted = jest.mocked(announcePlanRequest).mock.calls[0][0];
    expect([String(posted._id), posted.plan, posted.email]).toEqual([String(rows[0]._id), 'SMART', 'asha@brewlab.in']);
    expect(String(jest.mocked(confirmPlanRequest).mock.calls[0][0]._id)).toBe(String(rows[0]._id));
  });

  it('answers ok even when the confirmation email could not be sent', async () => {
    jest.mocked(confirmPlanRequest).mockResolvedValue(false);
    await expect(venuePlanRequestService.submit(REQUEST)).resolves.toEqual({ ok: true, message: null });
    expect(await VenuePlanRequestModel.countDocuments()).toBe(1);
  });

  it('folds the same request sent again within minutes into the first: no second row, post or email', async () => {
    await venuePlanRequestService.submit(REQUEST);
    await expect(venuePlanRequestService.submit({ ...REQUEST, email: ' asha@brewlab.IN ' })).resolves.toEqual({ ok: true, message: null });
    expect(await VenuePlanRequestModel.countDocuments()).toBe(1);
    expect(announcePlanRequest).toHaveBeenCalledTimes(1);
    expect(confirmPlanRequest).toHaveBeenCalledTimes(1);
    expect(logs.server.info).toHaveBeenCalledWith('venue-plan-request', 'submit', expect.objectContaining({ msg: 'Repeated plan request ignored' }));
  });

  it('keeps every different request, and the same one again once the window has passed', async () => {
    await venuePlanRequestService.submit(REQUEST);
    await venuePlanRequestService.submit({ ...REQUEST, plan: 'AI_SMART_PLUS' });
    await venuePlanRequestService.submit({ ...REQUEST, description: 'Also a second outlet in Kanpur, same owner.' });
    await VenuePlanRequestModel.collection.updateMany({}, { $set: { created_at: new Date(Date.now() - DUPLICATE_WINDOW_MS - 1000) } });
    await venuePlanRequestService.submit(REQUEST);
    expect(await VenuePlanRequestModel.countDocuments()).toBe(4);
    expect(announcePlanRequest).toHaveBeenCalledTimes(4);
  });

  it('refuses the Free plan and a bad field with a message the visitor can read, saving nothing', async () => {
    await expect(venuePlanRequestService.submit({ ...REQUEST, plan: 'FREE' })).rejects.toMatchObject({
      message: 'The Free plan needs no purchase. Choose a paid plan.',
      extensions: { code: 'BAD_USER_INPUT' },
    });
    await expect(venuePlanRequestService.submit({ ...REQUEST, phone_number: '12345' })).rejects.toMatchObject({
      message: 'Enter a valid 10-digit Indian mobile number',
    });
    expect(await VenuePlanRequestModel.countDocuments()).toBe(0);
    expect(announcePlanRequest).not.toHaveBeenCalled();
    expect(confirmPlanRequest).not.toHaveBeenCalled();
  });
});

describe('the Venues console', () => {
  async function seed() {
    await venuePlanRequestService.submit(REQUEST);
    await venuePlanRequestService.submit({ ...REQUEST, plan: 'BASIC', name: 'Blue Tokai', email: 'hello@bluetokai.com', phone_number: '9123456780' });
    await venuePlanRequestService.submit({ ...REQUEST, plan: 'AI_SMART_PLUS', name: 'Third Wave', email: 'ops@thirdwave.in', phone_number: '9988776655' });
    // One second apart, so newest-first is a fixed order rather than the same millisecond.
    const now = Date.now();
    for (const [index, name] of ['Asha Verma', 'Blue Tokai', 'Third Wave'].entries()) {
      await VenuePlanRequestModel.collection.updateOne({ name }, { $set: { created_at: new Date(now - (3 - index) * 1000) } });
    }
    return VenuePlanRequestModel.findOne({ name: 'Blue Tokai' }).lean();
  }

  it('pages the requests newest first, and searches name, email and mobile', async () => {
    await seed();
    const all = await venuePlanRequestService.table({});
    expect(all).toMatchObject({ total: 3, page: 1 });
    expect(all.rows.map((r) => r.name)).toEqual(['Third Wave', 'Blue Tokai', 'Asha Verma']);
    expect(all.rows[0]).toMatchObject({ plan: 'AI_SMART_PLUS', source: 'WEBSITE', status: 'NEW', note: '', created_at: expect.any(String) });
    expect((await venuePlanRequestService.table({ search: 'tokai' })).rows.map((r) => r.name)).toEqual(['Blue Tokai']);
    expect((await venuePlanRequestService.table({ search: 'thirdwave.in' })).rows.map((r) => r.name)).toEqual(['Third Wave']);
    expect((await venuePlanRequestService.table({ search: '91234' })).rows.map((r) => r.name)).toEqual(['Blue Tokai']);
    expect((await venuePlanRequestService.table({ search: '   ' })).total).toBe(3);
    expect((await venuePlanRequestService.table(null)).total).toBe(3);
  });

  it('filters by plan and by status', async () => {
    const tokai = await seed();
    await venuePlanRequestService.setStatus({ id: String(tokai?._id), status: 'CONTACTED' }, 'staff-1');
    const basic = await venuePlanRequestService.table({ filters: [{ field: 'plan', op: 'in', values: ['BASIC'] }] });
    expect(basic.rows.map((r) => r.name)).toEqual(['Blue Tokai']);
    const fresh = await venuePlanRequestService.table({ filters: [{ field: 'status', op: 'in', values: ['NEW'] }] });
    expect(fresh.rows.map((r) => r.name).sort()).toEqual(['Asha Verma', 'Third Wave']);
  });

  it('counts the requests in all and by status, every status listed even at zero', async () => {
    await expect(venuePlanRequestService.summary()).resolves.toEqual({
      total: 0,
      by_status: [
        { status: 'NEW', count: 0 },
        { status: 'CONTACTED', count: 0 },
        { status: 'CONVERTED', count: 0 },
        { status: 'NOT_INTERESTED', count: 0 },
      ],
    });
    const tokai = await seed();
    await venuePlanRequestService.setStatus({ id: String(tokai?._id), status: 'CONVERTED' }, 'staff-1');
    await expect(venuePlanRequestService.summary()).resolves.toEqual({
      total: 3,
      by_status: [
        { status: 'NEW', count: 2 },
        { status: 'CONTACTED', count: 0 },
        { status: 'CONVERTED', count: 1 },
        { status: 'NOT_INTERESTED', count: 0 },
      ],
    });
  });

  it('moves a request with a note, keeps the note when none is sent, and logs who did it', async () => {
    const tokai = await seed();
    const id = String(tokai?._id);
    await expect(venuePlanRequestService.setStatus({ id, status: 'CONTACTED', note: '  Called, sends the menu  ' }, 'staff-1')).resolves.toMatchObject({
      id,
      status: 'CONTACTED',
      note: 'Called, sends the menu',
    });
    await expect(venuePlanRequestService.setStatus({ id, status: 'CONVERTED' }, 'staff-2')).resolves.toMatchObject({
      status: 'CONVERTED',
      note: 'Called, sends the menu',
    });
    expect(logs.server.info).toHaveBeenCalledWith(
      'venue-plan-request',
      'setStatus',
      expect.objectContaining({ request_id: id, status: 'CONVERTED', actor_id: 'staff-2' })
    );
  });

  it('says a request is not found for an unknown or malformed id, and refuses an unknown status', async () => {
    await expect(venuePlanRequestService.setStatus({ id: new Types.ObjectId().toHexString(), status: 'NEW' }, 's')).rejects.toMatchObject({
      message: 'Plan request not found',
      extensions: { code: 'NOT_FOUND' },
    });
    await expect(venuePlanRequestService.setStatus({ id: 'not-an-id', status: 'NEW' }, 's')).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(venuePlanRequestService.setStatus({ id: new Types.ObjectId().toHexString(), status: 'WON' }, 's')).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT' },
    });
  });
});
