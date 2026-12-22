import { Types } from 'mongoose';

/**
 * A case's Activity tab: an attachment change is listed, and says THAT the
 * files changed instead of printing their links.
 */

const rows = jest.fn();
const total = jest.fn();

jest.mock('@modules/platform/tableChangeLog/tableChangeLog.model', () => ({
  TableChangeLogModel: {
    find: (...args: unknown[]) => {
      const chain = { sort: () => chain, skip: () => chain, limit: () => chain, select: () => chain, lean: () => rows(...args) };
      return chain;
    },
    countDocuments: (...args: unknown[]) => total(...args),
  },
}));
jest.mock('@modules/platform/e2eFlow/e2eFlow.model', () => ({ E2eFlowModel: { find: jest.fn() } }));
jest.mock('../../manualTest.model', () => ({
  ManualTestCaseModel: { collection: { collectionName: 'manual_test_cases' } },
  ManualTestColumnModel: { find: jest.fn() },
}));
jest.mock('../../manualTest.pub', () => ({
  iso: (value: Date | null) => (value ? value.toISOString() : null),
  peopleOf: jest.fn(async () => new Map()),
  personPub: () => null,
  requireId: jest.fn(),
}));

import { manualTestActivityService } from '../../manualTestActivity.service';

const CASE_ID = new Types.ObjectId().toHexString();

describe('manualTestActivityService.list — attachments', () => {
  beforeEach(() => {
    rows.mockReset();
    total.mockReset();
  });

  it('asks the change log for attachment changes', async () => {
    rows.mockResolvedValue([]);
    total.mockResolvedValue(0);
    await manualTestActivityService.list(CASE_ID, 0);
    const filter = total.mock.calls[0][0] as { $or: { field?: { $in: string[] } }[] };
    expect(filter.$or[1].field?.$in).toContain('attachments');
  });

  it('reports an attachment change without printing the links', async () => {
    const link = 'https://ik.imagekit.io/duncit/tests/manual/clip.mp4';
    rows.mockResolvedValue([
      {
        _id: new Types.ObjectId(),
        action: 'UPDATE',
        field: 'attachments',
        old_value: '[]',
        new_value: JSON.stringify([link]),
        actor_user_id: null,
        actor_name: 'Asha Tester',
        created_at: new Date('2026-12-22T09:00:00Z'),
      },
    ]);
    total.mockResolvedValue(1);
    const page = await manualTestActivityService.list(CASE_ID, 0);
    expect(page.total).toBe(1);
    expect(page.rows).toHaveLength(1);
    expect(page.rows[0]).toMatchObject({ field: 'attachments', old_value: '', new_value: '', actor: { name: 'Asha Tester' } });
    expect(JSON.stringify(page.rows[0])).not.toContain(link);
  });
});
