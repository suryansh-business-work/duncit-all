import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { NO_CONSENT } from '@utils/consent';
import { CLICKSTREAM_DEFAULT_ROLE_PERMISSIONS, CLICKSTREAM_PERMISSIONS } from '../../clickstream.permissions';
import { clickstreamAccessAdmin } from '../../access/clickstreamAccess.admin';
import { ClickstreamAccessGrantModel } from '../../access/clickstreamAccess.model';
import { clickstreamActorOf, clickstreamPermissionsOf, requireClickstream } from '../../access/clickstreamAccess';
import { ClickstreamAuditModel } from '../../audit/clickstreamAudit.model';
import { ClickstreamSettingsModel } from '../../config/clickstreamConfig.model';
import { forgetConfigState, loadSettingsDocument } from '../../config/clickstreamConfig.store';

/**
 * Who may do what: role defaults, grants (a role's replaces its defaults, a
 * person's adds and expires), the Super Admin holding everything, an AI never
 * holding pixel permissions, and every refusal written to the audit log.
 */

const DAY = 24 * 3_600_000;
const newId = () => new Types.ObjectId().toHexString();

const ctxFor = (user: { id: string; roles: string[] } | null, ai = false) =>
  ({
    user,
    device_id: null,
    consent: NO_CONSENT,
    client: ai ? { surface: 'MCP', app: 'mcp-tools' } : undefined,
    req: { headers: {} },
  }) as unknown as GraphQLContext;

const codeOf = async (work: Promise<unknown>) => {
  try {
    await work;
    return 'OK';
  } catch (error) {
    return String((error as { extensions?: { code?: unknown } }).extensions?.code ?? error);
  }
};

async function switchMcp(on: boolean) {
  await loadSettingsDocument();
  await ClickstreamSettingsModel.updateOne({ environment: 'staging' }, { $set: { 'features.mcp_access': on } });
  forgetConfigState();
}

beforeAll(() => ClickstreamAccessGrantModel.createIndexes());
beforeEach(() => forgetConfigState());

describe('clickstreamPermissionsOf', () => {
  it('gives each role its defaults, a member nothing, and several roles their union', async () => {
    const id = newId();
    expect([...(await clickstreamPermissionsOf({ id, roles: ['ANALYTICS_MANAGER'] }))].sort()).toEqual([...CLICKSTREAM_DEFAULT_ROLE_PERMISSIONS.ANALYTICS_MANAGER].sort());
    expect([...(await clickstreamPermissionsOf({ id, roles: ['TECH_MANAGER'] }))].sort()).toEqual([...CLICKSTREAM_DEFAULT_ROLE_PERMISSIONS.TECH_MANAGER].sort());
    expect((await clickstreamPermissionsOf({ id, roles: ['USER', 'HOST'] })).size).toBe(0);
    const both = await clickstreamPermissionsOf({ id, roles: ['ANALYTICS_MANAGER', 'TECH_MANAGER'] });
    expect(both.has('clickstream.analytics.user.view')).toBe(true);
    expect(both.has('clickstream.config.manage')).toBe(true);
  });

  it('never gives anyone a replay or a recording by default', async () => {
    const all = await clickstreamPermissionsOf({ id: newId(), roles: ['ANALYTICS_MANAGER', 'TECH_MANAGER'] });
    expect(all.has('clickstream.replays.view')).toBe(false);
    expect(all.has('clickstream.recordings.view')).toBe(false);
  });

  it('gives the Super Admin everything, whatever a grant says', async () => {
    await ClickstreamAccessGrantModel.create({ subject_type: 'ROLE', subject: 'SUPER_ADMIN', permissions: [] });
    expect((await clickstreamPermissionsOf({ id: newId(), roles: ['SUPER_ADMIN'] })).size).toBe(CLICKSTREAM_PERMISSIONS.length);
  });

  it('lets a role grant replace that role’s defaults', async () => {
    await ClickstreamAccessGrantModel.create({ subject_type: 'ROLE', subject: 'ANALYTICS_MANAGER', permissions: ['clickstream.heatmaps.view'] });
    expect([...(await clickstreamPermissionsOf({ id: newId(), roles: ['ANALYTICS_MANAGER'] }))]).toEqual(['clickstream.heatmaps.view']);
  });

  it('adds a person’s own grant until it expires', async () => {
    const now = new Date('2026-12-02T10:00:00Z');
    const live = newId();
    const lapsed = newId();
    const forever = newId();
    await ClickstreamAccessGrantModel.create([
      { subject_type: 'USER', subject: live, permissions: ['clickstream.replays.view'], note: 'Bug 12', expires_at: new Date(now.getTime() + DAY) },
      { subject_type: 'USER', subject: lapsed, permissions: ['clickstream.replays.view'], note: 'Bug 11', expires_at: now },
      { subject_type: 'USER', subject: forever, permissions: ['clickstream.export'], note: 'Reports' },
    ]);
    expect((await clickstreamPermissionsOf({ id: live, roles: ['ANALYTICS_MANAGER'] }, now)).has('clickstream.replays.view')).toBe(true);
    expect((await clickstreamPermissionsOf({ id: lapsed, roles: ['ANALYTICS_MANAGER'] }, now)).has('clickstream.replays.view')).toBe(false);
    expect([...(await clickstreamPermissionsOf({ id: forever, roles: [] }, now))]).toEqual(['clickstream.export']);
  });
});

describe('clickstreamActorOf', () => {
  it('takes the pixel permissions away from an AI, even one acting for the Super Admin', async () => {
    const user = { id: newId(), roles: ['SUPER_ADMIN'] };
    const ai = await clickstreamActorOf(user, 'AI');
    expect(ai.kind).toBe('AI');
    expect(ai.permissions.has('clickstream.recordings.view')).toBe(false);
    expect(ai.permissions.has('clickstream.recording_config.manage')).toBe(false);
    expect(ai.permissions.has('clickstream.replays.view')).toBe(true);
    expect((await clickstreamActorOf(user, 'HUMAN')).permissions.has('clickstream.recordings.view')).toBe(true);
  });
});

describe('requireClickstream', () => {
  it('refuses a caller who is not signed in', async () => {
    expect(await codeOf(requireClickstream(ctxFor(null), 'clickstream.analytics.global.view', 'getClickstreamOverview'))).toBe('UNAUTHENTICATED');
  });

  it('refuses a person without the permission and writes the refusal down', async () => {
    const user = { id: newId(), roles: ['ANALYTICS_MANAGER'] };
    expect(await codeOf(requireClickstream(ctxFor(user), 'clickstream.config.manage', 'updateClickstreamConfig'))).toBe('FORBIDDEN');
    expect(await ClickstreamAuditModel.findOne({ actor_id: user.id }).lean()).toMatchObject({
      category: 'SECURITY',
      action: 'updateClickstreamConfig',
      outcome: 'DENIED',
      actor_kind: 'HUMAN',
      message: 'Missing permission clickstream.config.manage',
      environment: 'staging',
    });
  });

  it('lets a person with the permission through', async () => {
    const user = { id: newId(), roles: ['ANALYTICS_MANAGER'] };
    const actor = await requireClickstream(ctxFor(user), 'clickstream.heatmaps.view', 'getClickstreamHeatmap');
    expect(actor).toMatchObject({ id: user.id, kind: 'HUMAN' });
    expect(await ClickstreamAuditModel.countDocuments()).toBe(0);
  });

  it('refuses every AI while MCP Analytics Access is off, the Super Admin’s included', async () => {
    const user = { id: newId(), roles: ['SUPER_ADMIN'] };
    expect(await codeOf(requireClickstream(ctxFor(user, true), 'clickstream.analytics.global.view', 'getClickstreamOverview'))).toBe('FORBIDDEN');
    expect(await ClickstreamAuditModel.findOne({ actor_id: user.id }).lean()).toMatchObject({
      actor_kind: 'AI',
      message: 'MCP Analytics Access is switched off in Clickstream configuration',
    });
  });

  it('lets an AI through once the switch is on and the person holds the MCP permission', async () => {
    await switchMcp(true);
    const actor = await requireClickstream(ctxFor({ id: newId(), roles: ['ANALYTICS_MANAGER'] }, true), 'clickstream.heatmaps.view', 'getClickstreamHeatmap');
    expect(actor.kind).toBe('AI');
  });

  it('refuses an AI whose person lacks the MCP permission, even with the switch on', async () => {
    await switchMcp(true);
    await ClickstreamAccessGrantModel.create({ subject_type: 'ROLE', subject: 'ANALYTICS_MANAGER', permissions: ['clickstream.heatmaps.view'] });
    const user = { id: newId(), roles: ['ANALYTICS_MANAGER'] };
    expect(await codeOf(requireClickstream(ctxFor(user, true), 'clickstream.heatmaps.view', 'getClickstreamHeatmap'))).toBe('FORBIDDEN');
    expect(await ClickstreamAuditModel.findOne({ actor_id: user.id }).lean()).toMatchObject({ message: 'Missing permission clickstream.mcp.access' });
  });

  it('never lets an AI look at a recording', async () => {
    await switchMcp(true);
    expect(await codeOf(requireClickstream(ctxFor({ id: newId(), roles: ['SUPER_ADMIN'] }, true), 'clickstream.recordings.view', 'getClickstreamRecording'))).toBe('FORBIDDEN');
  });
});

describe('clickstreamAccessAdmin.save', () => {
  const grantor = async (roles: string[]) => clickstreamActorOf({ id: newId(), roles }, 'HUMAN');

  it('lets someone give only what they hold themselves', async () => {
    const analyst = await grantor(['ANALYTICS_MANAGER']);
    const raw = { subject_type: 'USER', subject: newId(), permissions: ['clickstream.replays.view'], note: 'Bug 12', expires_at: new Date(Date.now() + DAY).toISOString() };
    expect(await codeOf(clickstreamAccessAdmin.save(raw, analyst))).toBe('FORBIDDEN');
    expect(await ClickstreamAuditModel.findOne({ actor_id: analyst.id }).lean()).toMatchObject({ category: 'SECURITY', message: 'Cannot give clickstream.replays.view' });
    expect(await ClickstreamAccessGrantModel.countDocuments()).toBe(0);

    const saved = await clickstreamAccessAdmin.save(raw, await grantor(['SUPER_ADMIN']));
    expect(saved).toMatchObject({ subject_type: 'USER', permissions: ['clickstream.replays.view'] });
    expect(await ClickstreamAuditModel.countDocuments({ category: 'ACCESS', action: 'saveClickstreamAccess' })).toBe(1);
  });

  it('needs a reason and an end within 90 days for a person, and refuses the Super Admin role', async () => {
    const admin = await grantor(['SUPER_ADMIN']);
    const person = { subject_type: 'USER', subject: newId(), permissions: ['clickstream.export'], note: 'Monthly report' };
    expect(await codeOf(clickstreamAccessAdmin.save(person, admin))).toBe('BAD_USER_INPUT');
    expect(await codeOf(clickstreamAccessAdmin.save({ ...person, expires_at: new Date(Date.now() + 91 * DAY).toISOString() }, admin))).toBe('BAD_USER_INPUT');
    expect(await codeOf(clickstreamAccessAdmin.save({ ...person, note: '', expires_at: new Date(Date.now() + DAY).toISOString() }, admin))).toBe('BAD_USER_INPUT');
    expect(await codeOf(clickstreamAccessAdmin.save({ subject_type: 'ROLE', subject: 'SUPER_ADMIN', permissions: [] }, admin))).toBe('BAD_USER_INPUT');
    expect(await codeOf(clickstreamAccessAdmin.save({ ...person, expires_at: new Date(Date.now() + 89 * DAY).toISOString() }, admin))).toBe('OK');
  });
});
