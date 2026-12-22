/**
 * Google Play's three App content answers, against a real database: a person's
 * word is kept with who gave it, taken back on request, refused when it is
 * incomplete, and written to the audit trail without a credential in sight.
 */
import { MobileAppAuditModel, MobileAppStateModel } from '../../mobileApp.model';
import { recordStoreDeclaration } from '../../declarations';

afterEach(async () => {
  await MobileAppStateModel.deleteMany({});
  await MobileAppAuditModel.deleteMany({});
});

describe('recordStoreDeclaration', () => {
  it('keeps who said the content rating and the data safety form are done, and when', async () => {
    const before = Date.now();
    await recordStoreDeclaration('CRM', { key: 'CONTENT_RATING', done: true }, 'ops@duncit.com');
    const state = await recordStoreDeclaration('CRM', { key: 'DATA_SAFETY', done: true }, 'ops@duncit.com');
    expect(state.declarations.content_rating_at?.getTime()).toBeGreaterThanOrEqual(before);
    expect(state.declarations.data_safety_at).toBeInstanceOf(Date);
    expect(state.declarations.recorded_by).toBe('ops@duncit.com');
    expect(state.platform).toBe('ANDROID');
  });

  it('keeps the Advertising ID answer as Yes or No, and refuses a missing one', async () => {
    const state = await recordStoreDeclaration('CRM', { key: 'AD_ID', done: true, ad_id: 'USES' }, 'ops@duncit.com');
    expect(state.declarations.ad_id).toBe('USES');
    for (const ad_id of [undefined, null, 'UNSET'] as never[]) {
      await expect(recordStoreDeclaration('CRM', { key: 'AD_ID', done: true, ad_id }, 'ops')).rejects.toThrow('Yes or No');
    }
    expect((await MobileAppStateModel.findOne({ app: 'CRM', platform: 'ANDROID' }))?.declarations.ad_id).toBe('USES');
  });

  it('takes a recorded declaration back', async () => {
    await recordStoreDeclaration('CRM', { key: 'CONTENT_RATING', done: true }, 'a');
    await recordStoreDeclaration('CRM', { key: 'AD_ID', done: true, ad_id: 'NONE' }, 'a');
    await recordStoreDeclaration('CRM', { key: 'CONTENT_RATING', done: false }, 'b');
    const state = await recordStoreDeclaration('CRM', { key: 'AD_ID', done: false, ad_id: 'USES' }, 'b');
    expect(state.declarations.content_rating_at).toBeNull();
    expect(state.declarations.ad_id).toBe('UNSET');
    expect(state.declarations.recorded_by).toBe('b');
  });

  it('refuses a declaration it does not know', async () => {
    await expect(recordStoreDeclaration('CRM', { key: 'PRIVACY' as never, done: true }, 'ops')).rejects.toThrow('Unknown declaration');
  });

  it('writes each change to the audit trail', async () => {
    await recordStoreDeclaration('CRM', { key: 'AD_ID', done: true, ad_id: 'NONE' }, 'ops@duncit.com');
    await recordStoreDeclaration('CRM', { key: 'DATA_SAFETY', done: false }, 'ops@duncit.com');
    const entries = await MobileAppAuditModel.find({ app: 'CRM' }).sort({ created_at: 1 }).lean();
    expect(entries.map((entry) => [entry.action, entry.platform, entry.summary, entry.actor])).toEqual([
      ['DECLARATION_RECORDED', 'ANDROID', 'AD_ID recorded (NONE)', 'ops@duncit.com'],
      ['DECLARATION_RECORDED', 'ANDROID', 'DATA_SAFETY taken back', 'ops@duncit.com'],
    ]);
  });
});
