/**
 * The Agents console's view of every club's WhatsApp automation: totals, one
 * row per club, the platform stop, and who may read it.
 */
import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { WaCommunicationModel } from '@modules/platform/whatsapp/waCommunication.model';
import { clubWhatsappResolvers } from '../../clubWa.resolver';
import { ClubWaDestinationStateModel, ClubWaEventModel, ClubWaGlobalModel, ClubWaSettingsModel } from '../../clubWa.model';
import { clubWaOverview } from '../../clubWa.overview';
import { club, T0, minutes } from '../support/clubWaFixtures';

const NOW = minutes(60);
const refusal = (code: string) => expect.objectContaining({ extensions: expect.objectContaining({ code }) });
const destination = (enabled = true) => ({ _id: new Types.ObjectId(), account_key: 'default', group_jid: '1203@g.us', group_name: 'Sketchers', primary: true, enabled, batch_minutes: 5, min_interval_minutes: 10 });

const events = (clubId: Types.ObjectId, status: string, n: number) =>
  ClubWaEventModel.collection.insertMany(
    Array.from({ length: n }, (_, i) => ({ club_id: clubId, event_key: `${String(clubId)}:${status}:${i}`, trigger: 'MEMBER_JOINED', status, created_at: T0 }))
  );
const message = (clubId: Types.ObjectId | null, status: string, at = NOW) =>
  WaCommunicationModel.collection.insertOne({ club_id: clubId, status, provider: 'OPENWA', recipient_kind: 'GROUP', source: 'AUTOMATION', created_at: at });

// The first query builds every index; done once here so no test pays for it in its own time.
beforeAll(async () => {
  await Promise.all([ClubWaSettingsModel.init(), ClubWaEventModel.init(), ClubWaDestinationStateModel.init(), ClubWaGlobalModel.init(), WaCommunicationModel.init()]);
}, 60_000);

describe('clubWaOverview', () => {
  it('counts every club, puts the one with failures first, and reads the stop', async () => {
    const quiet = await club({ club_name: 'Alpha Walkers' });
    const busy = await club({ club_name: 'Zeta Sketchers' });
    const stranger = await club({ club_name: 'Not automated' });
    await ClubWaSettingsModel.collection.insertMany([
      { club_id: quiet, enabled: true, paused: true, destinations: [destination(), destination(false)] },
      { club_id: busy, enabled: true, paused: false, destinations: [destination(), destination()] },
    ]);
    await events(busy, 'PENDING', 2);
    await events(busy, 'FAILED', 1);
    await events(quiet, 'SUPPRESSED', 3);
    await events(busy, 'SENT', 4);
    await message(busy, 'SENT');
    await message(busy, 'DELIVERED');
    await message(busy, 'FAILED');
    await message(busy, 'SENT', minutes(-60 * 30, NOW));
    await message(stranger, 'SENT');
    await message(null, 'SENT');
    await ClubWaDestinationStateModel.collection.insertMany([
      { club_id: busy, destination_id: new Types.ObjectId(), last_sent_at: minutes(10) },
      { club_id: busy, destination_id: new Types.ObjectId(), last_sent_at: minutes(20) },
    ]);
    await ClubWaGlobalModel.collection.insertOne({ key: 'GLOBAL', paused: true, reason: 'Meta review' });

    const overview = await clubWaOverview(NOW);
    expect(overview).toMatchObject({ global_paused: true, global_reason: 'Meta review', clubs_enabled: 2, clubs_paused: 1, groups: 3, pending: 2, failed: 1, suppressed: 3, sent_24h: 2, failed_24h: 1 });
    expect(overview.rows.map((row) => row.club_name)).toEqual(['Zeta Sketchers', 'Alpha Walkers']);
    expect(overview.rows[0]).toMatchObject({ club_id: String(busy), groups: 2, pending: 2, failed: 1, sent_24h: 2, failed_24h: 1, last_sent_at: minutes(20).toISOString(), paused: false });
    expect(overview.rows[1]).toMatchObject({ club_id: String(quiet), groups: 1, suppressed: 3, sent_24h: 0, last_sent_at: null, paused: true });
    expect(overview.rows[1].club_slug).toMatch(/^club-/);
  });

  it('answers an empty picture when no club runs it, and names a club that is gone by nothing', async () => {
    expect(await clubWaOverview(NOW)).toMatchObject({ global_paused: false, global_reason: '', clubs_enabled: 0, groups: 0, rows: [] });
    const gone = new Types.ObjectId();
    await ClubWaSettingsModel.collection.insertOne({ club_id: gone });
    const overview = await clubWaOverview(NOW);
    expect(overview.rows).toEqual([expect.objectContaining({ club_id: String(gone), club_name: '', club_slug: '', enabled: false, paused: false, groups: 0 })]);
    expect(overview.clubs_enabled).toBe(0);
  });

  it('sorts clubs with the same failures by what waits, then by name', async () => {
    const a = await club({ club_name: 'Bravo' });
    const b = await club({ club_name: 'Alpha' });
    const c = await club({ club_name: 'Charlie' });
    await ClubWaSettingsModel.collection.insertMany([a, b, c].map((club_id) => ({ club_id, enabled: true, destinations: [] })));
    await events(c, 'PENDING', 1);
    expect((await clubWaOverview(NOW)).rows.map((row) => row.club_name)).toEqual(['Charlie', 'Alpha', 'Bravo']);
  });
});

describe('who may read it', () => {
  const ask = (roles: string[] | null) =>
    clubWhatsappResolvers.Query.clubWhatsappOverview(undefined, undefined, makeContext(roles ? { id: new Types.ObjectId().toHexString(), roles } : null));

  it('lets the Agents console, Communications managers and SUPER_ADMIN in', async () => {
    for (const role of ['AGENTS_MANAGER', 'COMMUNICATIONS_MANAGER', 'SUPER_ADMIN']) await expect(ask([role])).resolves.toMatchObject({ rows: [] });
  });

  it('refuses a club admin, any other staff and nobody signed in', async () => {
    await expect(ask(['CITY_ADMIN'])).rejects.toEqual(refusal('FORBIDDEN'));
    await expect(ask(['USER'])).rejects.toEqual(refusal('FORBIDDEN'));
    await expect(ask(null)).rejects.toEqual(refusal('UNAUTHENTICATED'));
  });
});
