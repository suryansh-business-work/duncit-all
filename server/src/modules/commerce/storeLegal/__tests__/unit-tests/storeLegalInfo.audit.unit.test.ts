jest.mock('@modules/commerce/store/store.shared', () => ({ requireStoreAdmin: jest.fn() }));
jest.mock('../../storeGrievance.service', () => ({ storeGrievanceService: {} }));

import { requireStoreAdmin } from '@modules/commerce/store/store.shared';
import { storeLegalResolvers } from '../../storeLegal.resolver';
import { StoreLegalInfoModel } from '../../storeLegalInfo.model';

const mockAdmin = jest.mocked(requireStoreAdmin);

/** Recording the audit is store staff's alone, and touches nothing but the audit. */
describe('storeSaveDarkPatternAudit', () => {
  const input = { audited_on: '2026-12-31', certified_by: 'Asha Rao' };
  const save = () => storeLegalResolvers.Mutation.storeSaveDarkPatternAudit(null, { input }, {} as never);
  let stored: Record<string, unknown>;

  beforeEach(() => {
    stored = {};
    jest.spyOn(StoreLegalInfoModel, 'findOne').mockReturnValue({ lean: async () => stored } as never);
    jest.spyOn(StoreLegalInfoModel, 'updateOne').mockImplementation(((_key: unknown, change: { $set: object }) => {
      Object.assign(stored, change.$set);
      return Promise.resolve({});
    }) as never);
  });
  afterEach(() => jest.restoreAllMocks());

  it('saves the audit under the admin who recorded it and answers with what is published', async () => {
    mockAdmin.mockReturnValue({ id: 'admin-1' } as never);
    const result = await save();
    expect(stored).toEqual({ dark_pattern_audit: input, updated_by_id: 'admin-1' });
    expect(result.dark_pattern_audit).toMatchObject(input);
    expect(result.officer.name).toBe('');
  });

  it('writes nothing for someone who is not store staff', async () => {
    mockAdmin.mockImplementation(() => {
      throw new Error('Not allowed');
    });
    expect(save).toThrow('Not allowed');
    expect(StoreLegalInfoModel.updateOne).not.toHaveBeenCalled();
  });
});

describe('a store that never recorded an audit', () => {
  it('holds a blank one', () => {
    const { dark_pattern_audit } = new StoreLegalInfoModel({});
    expect([dark_pattern_audit.audited_on, dark_pattern_audit.certified_by]).toEqual(['', '']);
  });
});
