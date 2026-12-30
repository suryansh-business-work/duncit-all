/**
 * The team's view of one address or number, against a real database: what is on
 * record, the answers it may write down with their proof, the yes it must refuse,
 * and who may ask.
 */
jest.mock('@services/email/email.service', () => ({
  sendUnsubscribeConfirmationEmail: jest.fn().mockResolvedValue({ skipped: false }),
}));

import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { UserModel } from '@modules/access/user/user.model';
import { waLead } from '@modules/crm/marketing/crmAudience/__tests__/fixtures';
import { MailPreferenceEventModel } from '@modules/content/mailPreference/mailPreference.model';
import { mailPreferenceService } from '@modules/content/mailPreference/mailPreference.service';
import { whatsappPreferenceService } from '@modules/platform/whatsapp/whatsapp.preference.service';
import { addressConsentService as service, consentAddress } from '../../addressConsent.service';
import { agreedAddresses } from '../../agreedAddresses';
import { marketingConsentResolvers } from '../../marketingConsent.resolver';

const PROOF = 'Ticked the box on the stall form';
const input = (over: Record<string, unknown> = {}) => ({
  channel: 'EMAIL',
  address: 'asha@x.com',
  agreed: true,
  proof_source: 'FORM',
  proof: PROOF,
  ...over,
});
const fieldOf = async (run: () => Promise<unknown>) => {
  try {
    await run();
  } catch (error) {
    return (error as { extensions?: { field?: string } }).extensions?.field;
  }
  return 'nothing was refused';
};
const teamMember = async () =>
  String((await UserModel.create({ auth: { email: `t${new Types.ObjectId()}@duncit.com` }, profile: { first_name: 'Ravi', last_name: 'Kumar' } }))._id);

describe('an address', () => {
  it('is filed as an email in lower case or a number with its country code', () => {
    expect(consentAddress('EMAIL', '  Asha@X.com ')).toBe('asha@x.com');
    expect(consentAddress('WHATSAPP', '+91 (98765) 000-01')).toBe('919876500001');
  });

  it.each([
    ['EMAIL', 'asha'],
    ['EMAIL', ''],
    ['WHATSAPP', '12345'],
    ['WHATSAPP', 'asha@x.com'],
  ] as const)('that is not one on %s is refused', async (channel, raw) => {
    expect(await fieldOf(async () => consentAddress(channel, raw))).toBe('address');
  });
});

describe('what is on record', () => {
  it('is nothing, and never a yes, for somebody who was never asked', async () => {
    expect(await service.lookup('EMAIL', 'nobody@x.com')).toEqual({
      channel: 'EMAIL',
      address: 'nobody@x.com',
      agreed: false,
      opted_out: false,
      do_not_campaign: false,
      history: [],
    });
  });

  it('reads a row written before the trigger and the proof were kept', async () => {
    const created_at = new Date('2026-01-02T03:04:05Z');
    await MailPreferenceEventModel.collection.insertOne({ email: 'old@x.com', category: 'marketing', enabled: true, created_at });
    const found = await service.lookup('EMAIL', 'old@x.com');
    expect(found.agreed).toBe(true);
    expect(found.history).toEqual([
      { agreed: true, trigger: '', source: '', wording: '', proof_source: null, proof: '', recorded_by_name: '', created_at: created_at.toISOString() },
    ]);
  });

  it('shows a yes the person gave themselves, by a START reply', async () => {
    await whatsappPreferenceService.applyReplyKeyword('919876500001', 'START');
    const found = await service.lookup('WHATSAPP', '+91 98765 00001');
    expect(found).toMatchObject({ agreed: true, opted_out: false });
    expect(found.history[0]).toMatchObject({ agreed: true, trigger: 'REPLY_KEYWORD', proof_source: null, proof: '', recorded_by_name: '' });
  });
});

describe('an answer the team records', () => {
  it.each([
    ['EMAIL', 'asha@x.com'],
    ['WHATSAPP', '919876500001'],
  ] as const)('on %s is kept with its proof and who wrote it', async (channel, address) => {
    const by = await teamMember();
    const saved = await service.record(input({ channel, address }), by);
    expect(saved).toMatchObject({ channel, address, agreed: true });
    expect(saved.history[0]).toMatchObject({
      agreed: true,
      trigger: 'TEAM_RECORDED',
      proof_source: 'FORM',
      proof: PROOF,
      recorded_by_name: 'Ravi Kumar',
      wording: '',
    });
  });

  it('of no stops marketing, and the team cannot turn it back on', async () => {
    const by = await teamMember();
    const saved = await service.record(input({ agreed: false }), by);
    expect(saved).toMatchObject({ agreed: false, opted_out: true });
    expect(await fieldOf(() => service.record(input(), by))).toBe('address');
  });

  it('never writes a yes over the person’s own no', async () => {
    await mailPreferenceService.apply('asha@x.com', ['marketing'], false, { trigger: 'UNSUBSCRIBE_LINK', confirm: false });
    expect(await fieldOf(() => service.record(input(), 'u1'))).toBe('address');
    expect((await service.lookup('EMAIL', 'asha@x.com')).history).toHaveLength(1);
  });

  it('never writes a yes for a number the CRM flagged, and still takes a no', async () => {
    await waLead('919876500003', { name: 'Flagged', do_not_campaign: true });
    const flagged = input({ channel: 'WHATSAPP', address: '919876500003' });
    expect(await fieldOf(() => service.record(flagged, 'u1'))).toBe('address');
    expect(await service.record({ ...flagged, agreed: false }, 'u1')).toMatchObject({ agreed: false, do_not_campaign: true, opted_out: true });
  });

  it.each([
    ['no proof', { proof: undefined }, 'proof'],
    ['proof too short', { proof: '   short   ' }, 'proof'],
    ['proof too long', { proof: 'x'.repeat(501) }, 'proof'],
    ['a source that is not one', { proof_source: 'GUESS' }, 'proof_source'],
    ['a channel that is not one', { channel: 'PUSH' }, 'channel'],
    ['no answer', { agreed: undefined }, 'agreed'],
    ['a bad address', { address: 'asha' }, 'address'],
  ])('with %s is refused and nothing is written', async (_name, over, field) => {
    expect(await fieldOf(() => service.record(input(over), 'u1'))).toBe(field);
    expect((await service.lookup('EMAIL', 'asha@x.com')).history).toEqual([]);
  });

  it('that is not an answer at all is refused', async () => {
    expect(await fieldOf(() => service.record(null, 'u1'))).toBe('input');
  });
});

describe('who has said yes', () => {
  it('goes by the last answer, matching an email whatever its case', async () => {
    const say = (email: string, enabled: boolean) => mailPreferenceService.apply(email, ['marketing'], enabled, { trigger: 'SETTINGS', confirm: false });
    await say('yes@x.com', true);
    await say('back@x.com', false);
    await say('back@x.com', true);
    await say('gone@x.com', true);
    await say('gone@x.com', false);
    const asked = ['YES@x.com', 'back@x.com', 'gone@x.com', 'never@x.com'];
    expect([...(await agreedAddresses('EMAIL', asked))].sort()).toEqual(['YES@x.com', 'back@x.com']);
    expect([...(await agreedAddresses('WHATSAPP', []))]).toEqual([]);
  });
});

describe('who may ask', () => {
  const { Query, Mutation } = marketingConsentResolvers;
  const as = (...roles: string[]) => ({ user: { id: 'u1', roles } }) as unknown as GraphQLContext;

  it('lets the marketing team look up and record either channel', async () => {
    await expect(Query.addressConsent(null, { channel: 'EMAIL', address: 'a@x.com' }, as('MARKETING_MANAGER'))).resolves.toMatchObject({ agreed: false });
    await expect(Mutation.recordAddressConsent(null, { input: input() }, as('MARKETING_MANAGER'))).resolves.toMatchObject({ agreed: true });
  });

  it('gives the communications team WhatsApp only', async () => {
    const ctx = as('COMMUNICATIONS_MANAGER');
    await expect(Query.addressConsent(null, { channel: 'WHATSAPP', address: '919876500001' }, ctx)).resolves.toMatchObject({ channel: 'WHATSAPP' });
    await expect(async () => Query.addressConsent(null, { channel: 'EMAIL', address: 'a@x.com' }, ctx)).rejects.toThrow();
    await expect(async () => Mutation.recordAddressConsent(null, { input: input() }, ctx)).rejects.toThrow();
  });

  it('refuses a member and a visitor', async () => {
    for (const ctx of [as('USER'), { user: null } as unknown as GraphQLContext]) {
      await expect(async () => Query.addressConsent(null, { channel: 'EMAIL', address: 'a@x.com' }, ctx)).rejects.toThrow();
      await expect(async () => Mutation.recordAddressConsent(null, { input: input() }, ctx)).rejects.toThrow();
    }
  });
});
