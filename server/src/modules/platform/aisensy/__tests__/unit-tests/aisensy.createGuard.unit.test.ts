/**
 * The guard's answers when its own database misbehaves — a claim that cannot be
 * written, released or marked done. The normal paths, against a real unique
 * index, are aisensy.createGuard.int.test.ts.
 */
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn() } } }));
jest.mock('../../aisensy.project', () => ({
  listTemplates: jest.fn(),
  listCampaigns: jest.fn(),
  createTemplate: jest.fn(),
  createCampaign: jest.fn(),
}));
jest.mock('../../aisensy.createClaim.model', () => ({
  AisensyCreateClaimModel: {
    create: jest.fn(),
    findOneAndUpdate: jest.fn(),
    findOne: jest.fn(),
    deleteOne: jest.fn(),
    updateOne: jest.fn(),
  },
}));

import { logs } from '@observability/log';
import { createCampaign, listCampaigns } from '../../aisensy.project';
import { AisensyCreateClaimModel } from '../../aisensy.createClaim.model';
import { CREATE_IN_PROGRESS, createCampaignOnce, normalizeName } from '../../aisensy.createGuard';

const claims = AisensyCreateClaimModel as unknown as Record<string, jest.Mock>;
const warn = logs.server.warn as jest.Mock;
const lean = (value: unknown) => ({ lean: jest.fn().mockResolvedValue(value) });
const duplicateKey = Object.assign(new Error('E11000 duplicate key'), { code: 11000 });

beforeEach(() => {
  jest.clearAllMocks();
  claims.create.mockResolvedValue({});
  claims.deleteOne.mockResolvedValue({ deletedCount: 1 });
  claims.updateOne.mockResolvedValue({ modifiedCount: 1 });
  (listCampaigns as jest.Mock).mockResolvedValue([]);
  (createCampaign as jest.Mock).mockResolvedValue({ name: 'welcome', status: 'LIVE', template_name: 'welcome_offer' });
});

describe('normalizeName', () => {
  it('trims, folds case and collapses inner whitespace', () => {
    expect(normalizeName('  Welcome \t  Offer ')).toBe('welcome offer');
    expect(normalizeName('WELCOME_OFFER')).toBe('welcome_offer');
  });

  it('reads nothing as an empty name', () => {
    expect(normalizeName(undefined)).toBe('');
    expect(normalizeName(null)).toBe('');
  });
});

describe('when the claim store fails', () => {
  it('passes on a write failure that is not a name collision, and creates nothing', async () => {
    claims.create.mockRejectedValue(new Error('not primary'));

    await expect(createCampaignOnce('welcome_offer', 'welcome')).rejects.toThrow('not primary');
    expect(claims.findOneAndUpdate).not.toHaveBeenCalled();
    expect(createCampaign).not.toHaveBeenCalled();
  });

  it('refuses as in progress when the holder let go between the collision and the read', async () => {
    claims.create.mockRejectedValue(duplicateKey);
    claims.findOneAndUpdate.mockReturnValue(lean(null));
    claims.findOne.mockReturnValue(lean(null));

    await expect(createCampaignOnce('welcome_offer', 'welcome')).rejects.toMatchObject({
      extensions: { code: CREATE_IN_PROGRESS },
    });
    expect(createCampaign).not.toHaveBeenCalled();
  });

  it('still reports AiSensy’s failure when the claim cannot be released, and says so in the log', async () => {
    (createCampaign as jest.Mock).mockRejectedValue(new Error('AiSensy Project API: HTTP 500'));
    claims.deleteOne.mockRejectedValue(new Error('connection lost'));

    await expect(createCampaignOnce('welcome_offer', 'welcome')).rejects.toThrow('HTTP 500');
    expect(warn).toHaveBeenCalledWith(
      'aisensy',
      'createClaim',
      expect.objectContaining({ kind: 'campaign', msg: 'claim not released; its lease will free it' })
    );
  });

  it('returns the created campaign even when the claim cannot be marked done', async () => {
    claims.updateOne.mockRejectedValue(new Error('connection lost'));

    await expect(createCampaignOnce('welcome_offer', 'welcome')).resolves.toMatchObject({ name: 'welcome' });
    expect(warn).toHaveBeenCalledWith('aisensy', 'createClaim', expect.objectContaining({ kind: 'campaign' }));
    expect(claims.deleteOne).not.toHaveBeenCalled();
  });
});
