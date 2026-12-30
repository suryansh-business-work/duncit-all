/**
 * A reported gig, from the member's report to Legal's take-down, and what the
 * take-down leaves its poster and everyone else able to do.
 */
jest.mock('../../report.email', () => ({
  sendReportNotice: jest.fn().mockResolvedValue(undefined),
  sendContentReportMessage: jest.fn().mockResolvedValue(null),
}));
jest.mock('@modules/access/user/effective-roles', () => ({
  effectiveRoleKeys: jest.fn().mockResolvedValue(['USER', 'HOST']),
}));

import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { gigAdminService } from '@modules/engagement/gigJob/gigAdmin.service';
import { GigJobModel } from '@modules/engagement/gigJob/gigJob.model';
import { gigJobService } from '@modules/engagement/gigJob/gigJob.service';
import { contentReportResolvers } from '../../report.resolver';
import { reportCategoryService } from '../../reportCategory.service';
import { takeDownGig } from '../../report.gig';

const { Mutation, Query } = contentReportResolvers;
const newId = () => new Types.ObjectId().toHexString();
const poster = newId();
const memberCtx = (id = newId()) => makeContext({ id, roles: ['USER'] });
const legalCtx = () => makeContext({ id: newId(), roles: ['LEGAL_MANAGER'] });

const postGig = (over: Record<string, unknown> = {}) =>
  GigJobModel.create({
    poster_user_id: new Types.ObjectId(poster),
    poster_role: 'HOST',
    poster_name: 'Asha',
    category_id: new Types.ObjectId(),
    title: 'Photographer wanted',
    description: 'Pay a deposit first.',
    city: 'Lucknow',
    contact_name: 'Asha',
    contact_phone: '+919876543210',
    contact_email: 'asha@example.com',
    ...over,
  });

const file = async (gigId: string, ctx = memberCtx()) => {
  const [category] = await reportCategoryService.listActive();
  return Mutation.reportGig({}, { gig_id: gigId, reason: category.key, details: 'Asks for money' }, ctx);
};

const codeOf = async (run: Promise<unknown>) => {
  const error = await run.then(
    () => null,
    (e: { extensions?: { code?: string } }) => e
  );
  return error?.extensions?.code;
};

beforeEach(async () => {
  await reportCategoryService.seedDefaults();
});

describe('reporting a gig', () => {
  it("files it with the gig's own words and never the poster's contact", async () => {
    const gig = await postGig();
    const receipt = await file(gig.id);
    expect(receipt.report_no).toMatch(/^RPT-/);
    const report = await Query.contentReport({}, { id: receipt.id }, legalCtx());
    expect(report).toMatchObject({
      target_type: 'GIG',
      target_id: gig.id,
      target_caption: 'Photographer wanted\nAsha\nPay a deposit first.',
      target_preview_url: '',
      target_live: true,
      details: 'Asks for money',
    });
    expect(JSON.stringify(report)).not.toMatch(/9876543210|asha@example\.com/);
  });

  it('refuses a visitor, the poster, a repeat, and a gig that is not there', async () => {
    const gig = await postGig();
    const reporter = memberCtx();
    await file(gig.id, reporter);
    expect(await codeOf(file(gig.id, reporter))).toBe('REPORT_ALREADY_PENDING');
    expect(await codeOf(file(gig.id, memberCtx(poster)))).toBe('BAD_USER_INPUT');
    expect(await codeOf(file(gig.id, makeContext(null)))).toBe('UNAUTHENTICATED');
    expect(await codeOf(file(newId()))).toBe('NOT_FOUND');
    expect(await codeOf(file('nope'))).toBe('NOT_FOUND');
  });
});

describe('taking a reported gig down', () => {
  const takenDown = async () => {
    const gig = await postGig();
    const receipt = await file(gig.id);
    const report = await Mutation.takeDownReportedContent({}, { id: receipt.id, note: 'Scam' }, legalCtx());
    return { gig, report };
  };

  it('closes it and hides it from everyone but its poster', async () => {
    const { gig, report } = await takenDown();
    expect(report).toMatchObject({ status: 'ACTIONED', target_live: false });
    const viewer = newId();
    expect((await gigJobService.board(viewer)).total).toBe(0);
    expect(await gigJobService.get(viewer, gig.id)).toBeNull();
    expect(await gigJobService.get(poster, gig.id)).toMatchObject({ id: gig.id, status: 'CLOSED' });
    expect(await codeOf(gigJobService.revealContact(viewer, gig.id))).toBe('NOT_FOUND');
    expect(await gigJobService.revealContact(poster, gig.id)).toMatchObject({ phone: '+919876543210' });
    expect(await codeOf(file(gig.id))).toBe('NOT_FOUND');
  });

  it('cannot be undone by the poster, only by staff', async () => {
    const { gig } = await takenDown();
    expect(await codeOf(gigJobService.setStatus(poster, gig.id, 'OPEN'))).toBe('FORBIDDEN');
    expect(await codeOf(gigJobService.update(poster, gig.id, {}))).toBe('FORBIDDEN');
    await gigAdminService.setStatus(newId(), gig.id, 'CLOSED');
    expect((await GigJobModel.findById(gig.id))?.taken_down_at).toBeInstanceOf(Date);
    await gigAdminService.setStatus(newId(), gig.id, 'OPEN');
    expect((await gigJobService.board(newId())).rows.map((row) => row.id)).toEqual([gig.id]);
    // Up again, so its poster may close it like any other gig.
    expect(await gigJobService.setStatus(poster, gig.id, 'CLOSED')).toMatchObject({ status: 'CLOSED' });
  });

  it('answers false for a gig already down or deleted', async () => {
    const { gig } = await takenDown();
    expect(await takeDownGig(gig.id)).toBe(false);
    expect(await takeDownGig(newId())).toBe(false);
  });
});
