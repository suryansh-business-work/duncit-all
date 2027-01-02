import { legalInfoResolvers } from '../../legalInfo.resolver';
import { LegalInfoModel } from '../../legalInfo.model';

const contextFor = (roles: string[]) => ({ user: { id: 'legal-1', roles } }) as never;

/** Recording Duncit's audit is Legal's alone, and touches nothing but the audit. */
describe('saveDarkPatternAudit', () => {
  const input = { audited_on: '2026-12-31', certified_by: 'Asha Rao' };
  const save = (roles: string[], given = input) =>
    legalInfoResolvers.Mutation.saveDarkPatternAudit(null, { input: given }, contextFor(roles));
  let stored: Record<string, unknown>;

  beforeEach(() => {
    stored = {};
    jest.spyOn(LegalInfoModel, 'findOne').mockReturnValue({ lean: async () => stored } as never);
    jest.spyOn(LegalInfoModel, 'updateOne').mockImplementation(((_key: unknown, change: { $set: object }) => {
      Object.assign(stored, change.$set);
      return Promise.resolve({});
    }) as never);
  });
  afterEach(() => jest.restoreAllMocks());

  it('saves the audit under the Legal manager and publishes it beside the company details', async () => {
    const result = await save(['LEGAL_MANAGER']);
    expect(stored).toEqual({ dark_pattern_audit: input, updated_by_id: 'legal-1' });
    expect(result.dark_pattern_audit).toMatchObject(input);
    expect(result.legal_name).toBe('');
  });

  it('refuses a blank signer and writes nothing', async () => {
    await expect(save(['LEGAL_MANAGER'], { ...input, certified_by: ' ' })).rejects.toThrow('Certified by');
    expect(LegalInfoModel.updateOne).not.toHaveBeenCalled();
  });

  it('writes nothing for someone outside Legal', () => {
    expect(() => save(['HOST'])).toThrow();
    expect(LegalInfoModel.updateOne).not.toHaveBeenCalled();
  });
});

describe('a company that never recorded an audit', () => {
  it('holds a blank one', () => {
    const { dark_pattern_audit } = new LegalInfoModel({});
    expect([dark_pattern_audit.audited_on, dark_pattern_audit.certified_by]).toEqual(['', '']);
  });
});
