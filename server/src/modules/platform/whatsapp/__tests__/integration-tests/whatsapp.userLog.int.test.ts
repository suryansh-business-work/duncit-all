/** One person's WhatsApp template messages (Admin › Users › WhatsApp), and who may read them. */
import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { WaMessageLogModel } from '../../waMessageLog.model';
import { waAutomationResolvers } from '../../whatsapp.resolver';
import { userWhatsappLog } from '../../whatsapp.userLog';

const refusal = (code: string) => expect.objectContaining({ extensions: expect.objectContaining({ code }) });
const log = (user: Types.ObjectId | null, over: Record<string, unknown> = {}) =>
  WaMessageLogModel.collection.insertOne({ event_key: 'USER_CLUB_WELCOME', campaign: 'club_welcome_user', category: 'notification', audience: 'USER', recipient_user_id: user, destination: '919800000001', status: 'SENT', params: ['Asha'], created_at: new Date('2026-12-02T10:00:00.000Z'), ...over });

beforeAll(async () => {
  await WaMessageLogModel.init();
}, 60_000);

describe('userWhatsappLog', () => {
  it('lists only that person’s messages, newest first, and filters by status', async () => {
    const asha = new Types.ObjectId();
    await log(asha);
    await log(asha, { event_key: 'USER_BACKOUT_CONFIRMED', status: 'SKIPPED', reason: 'Scenario off', created_at: new Date('2026-12-02T11:00:00.000Z') });
    await log(new Types.ObjectId());
    await log(null);
    const page = await userWhatsappLog(String(asha), null);
    expect(page.total).toBe(2);
    expect(page.rows.map((row) => row.event_key)).toEqual(['USER_BACKOUT_CONFIRMED', 'USER_CLUB_WELCOME']);
    expect(page.rows[0]).toMatchObject({ status: 'SKIPPED', reason: 'Scenario off', recipient_user_id: String(asha), entity_id: '', media_url: '' });
    const skipped = await userWhatsappLog(String(asha), { filters: [{ field: 'status', op: 'eq', value: 'SKIPPED' }] } as never);
    expect(skipped.rows).toHaveLength(1);
  });

  it('answers an empty page for an id that is not one', async () => {
    expect(await userWhatsappLog('nope', { page_size: 10 } as never)).toEqual({ rows: [], total: 0, page: 1, page_size: 10 });
    expect(await userWhatsappLog('nope', null)).toMatchObject({ page_size: 25 });
  });
});

describe('who may read it', () => {
  const ask = (roles: string[]) => waAutomationResolvers.Query.userWhatsappMessageLogs(undefined, { user_id: new Types.ObjectId().toHexString() }, makeContext({ id: new Types.ObjectId().toHexString(), roles }));

  it('lets admins and log readers in, and nobody else', async () => {
    await expect(ask(['SUPER_ADMIN'])).resolves.toMatchObject({ total: 0 });
    await expect(ask(['COMMUNICATIONS_MANAGER'])).resolves.toMatchObject({ total: 0 });
    // The resolver refuses before it reads anything, synchronously like its neighbours.
    expect(() => ask(['USER'])).toThrow(refusal('FORBIDDEN'));
  });
});
