import { openToken, sealToken } from '@modules/crm/marketing/social/social.tokens';
import { OPENWA_SETTINGS_KEY, OpenWaSettingsModel } from '../../openwa.model';
import { DEFAULT_DISABLED, getOpenWaSettings, updateOpenWaSettings, webhookSecret } from '../../openwa.settings';

/** Tech › OpenWA › Settings: the defaults, who may change what, the checks, and the webhook secret. */
const MANAGER = { id: 'tech-1', superAdmin: false };
const SUPER = { id: 'super-1', superAdmin: true };
const refusal = async (raw: unknown, by = MANAGER) => {
  try {
    await updateOpenWaSettings(raw, by);
    return null;
  } catch (error) {
    const { message, extensions } = error as { message: string; extensions: { code: string } };
    return { message, code: extensions.code };
  }
};

beforeAll(() => OpenWaSettingsModel.createIndexes());
afterEach(() => jest.restoreAllMocks());

describe('getOpenWaSettings', () => {
  it('answers the safe defaults before anyone saves anything', async () => {
    expect(await getOpenWaSettings()).toEqual({
      read_roles: ['TECH_MANAGER'],
      write_roles: ['TECH_MANAGER'],
      destructive_roles: ['TECH_MANAGER'],
      disabled_capabilities: [...DEFAULT_DISABLED],
      blocked_accounts: [],
      blocked_chats: [],
      group_writes_need_allowlist: false,
      allowed_write_chats: [],
      writes_per_minute: 10,
      writes_per_hour: 120,
      sends_per_day_per_account: 200,
      event_retention_days: 30,
      audit_retention_days: 365,
      events_enabled: true,
      updated_by: null,
      updated_at: null,
    });
  });

  it('keeps the defaults for what a stored row leaves out', async () => {
    await OpenWaSettingsModel.collection.insertOne({ key: OPENWA_SETTINGS_KEY, webhook_secret: 'sealed' });
    expect(await getOpenWaSettings()).toMatchObject({ read_roles: ['TECH_MANAGER'], disabled_capabilities: [...DEFAULT_DISABLED], writes_per_minute: 10, events_enabled: true, updated_at: null });
  });
});

describe('updateOpenWaSettings', () => {
  it('saves the fields given, chats in the gateway’s form, and who saved them', async () => {
    const saved = await updateOpenWaSettings(
      { blocked_chats: ['+91 98111 12222'], allowed_write_chats: ['120363@G.US'], group_writes_need_allowlist: true, writes_per_minute: 5, disabled_capabilities: [] },
      MANAGER
    );
    expect(saved).toMatchObject({
      blocked_chats: ['919811112222@c.us'],
      allowed_write_chats: ['120363@g.us'],
      group_writes_need_allowlist: true,
      writes_per_minute: 5,
      writes_per_hour: 120,
      disabled_capabilities: [],
      read_roles: ['TECH_MANAGER'],
      updated_by: 'tech-1',
    });
    expect(Number.isNaN(Date.parse(saved.updated_at ?? ''))).toBe(false);
    expect(await getOpenWaSettings()).toEqual(saved);
  });

  it('lets only a Super Admin change who may use OpenWA', async () => {
    expect(await refusal({ write_roles: ['CRM_MANAGER'] })).toEqual({ message: 'Only a Super Admin can change who may use OpenWA.', code: 'FORBIDDEN' });
    expect(await updateOpenWaSettings({ read_roles: ['TECH_MANAGER', 'CRM_MANAGER'], destructive_roles: [] }, SUPER)).toMatchObject({
      read_roles: ['TECH_MANAGER', 'CRM_MANAGER'],
      destructive_roles: [],
      write_roles: ['TECH_MANAGER'],
    });
  });

  it('refuses a seat that cannot be given, an unknown capability, a chat it cannot read and an unknown field', async () => {
    expect(await refusal({ read_roles: ['MEMBER'] }, SUPER)).toMatchObject({ code: 'BAD_USER_INPUT', message: expect.stringContaining('read_roles.0') });
    expect(await refusal({ disabled_capabilities: ['Nope_op'] })).toEqual({ message: 'disabled_capabilities.0: Name a capability by its operation id.', code: 'BAD_USER_INPUT' });
    expect(await refusal({ blocked_chats: ['nobody'] })).toMatchObject({ message: expect.stringMatching(/^blocked_chats\.0: nobody: Name the chat by/) });
    expect(await refusal({ webhook_secret: 'mine' })).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(await refusal({ blocked_accounts: ['  '] })).toMatchObject({ code: 'BAD_USER_INPUT' });
  });

  it('holds every number to its range', async () => {
    for (const raw of [{ writes_per_minute: 0 }, { writes_per_minute: 61 }, { writes_per_hour: 1_001 }, { sends_per_day_per_account: 0 }, { event_retention_days: 366 }, { audit_retention_days: 29 }, { writes_per_minute: 1.5 }]) {
      expect(await refusal(raw)).toMatchObject({ code: 'BAD_USER_INPUT' });
    }
    expect(await updateOpenWaSettings({ writes_per_minute: 60, writes_per_hour: 1_000, sends_per_day_per_account: 1_000, event_retention_days: 365, audit_retention_days: 30 }, MANAGER)).toMatchObject({
      writes_per_minute: 60,
      audit_retention_days: 30,
    });
  });

  it('refuses more writes a minute than an hour, against what is already stored', async () => {
    await updateOpenWaSettings({ writes_per_hour: 20 }, MANAGER);
    const words = { message: 'Writes per minute cannot be more than writes per hour.', code: 'BAD_USER_INPUT' };
    expect(await refusal({ writes_per_minute: 30 })).toEqual(words);
    expect(await refusal({ writes_per_minute: 5, writes_per_hour: 3 })).toEqual(words);
    expect((await updateOpenWaSettings({ writes_per_minute: 20 }, MANAGER)).writes_per_minute).toBe(20);
  });
});

describe('webhookSecret', () => {
  it('mints a secret once, keeps it sealed, and answers the same one after', async () => {
    const first = await webhookSecret();
    expect(first).toMatch(/^[0-9a-f]{64}$/);
    const stored = await OpenWaSettingsModel.findOne({ key: OPENWA_SETTINGS_KEY }).lean();
    expect(stored?.webhook_secret).not.toBe(first);
    expect(openToken(stored?.webhook_secret)).toBe(first);
    expect(await webhookSecret()).toBe(first);
  });

  it('adds the secret to settings saved before it, leaving them as they were', async () => {
    await updateOpenWaSettings({ writes_per_minute: 4 }, MANAGER);
    const secret = await webhookSecret();
    expect(secret).toHaveLength(64);
    expect((await getOpenWaSettings()).writes_per_minute).toBe(4);
  });

  it('takes the secret another server saved first when both start together', async () => {
    jest.spyOn(OpenWaSettingsModel, 'updateOne').mockImplementationOnce((async () => {
      await OpenWaSettingsModel.collection.insertOne({ key: OPENWA_SETTINGS_KEY, webhook_secret: sealToken('the-winner') });
      throw Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
    }) as never);
    expect(await webhookSecret()).toBe('the-winner');
  });

  it('answers the minted secret when the save left nothing to read back', async () => {
    jest.spyOn(OpenWaSettingsModel, 'updateOne').mockImplementationOnce((async () => ({ acknowledged: true })) as never);
    expect(await webhookSecret()).toMatch(/^[0-9a-f]{64}$/);
  });

  // A sealed value whose tag does not match this stack's key, like production's row cloned into staging.
  const sealedElsewhere = () => {
    const parts = sealToken('production-secret').split(':'); // enc, v1, iv, tag, ciphertext
    parts[3] = Buffer.alloc(16).toString('base64');
    return parts.join(':');
  };

  it('replaces a stored secret it cannot open with a new one, and keeps the other settings', async () => {
    const foreign = sealedElsewhere();
    expect(() => openToken(foreign)).toThrow('could not be opened');
    await OpenWaSettingsModel.collection.insertOne({ key: OPENWA_SETTINGS_KEY, webhook_secret: foreign, writes_per_minute: 3 });
    const secret = await webhookSecret();
    expect(secret).toMatch(/^[0-9a-f]{64}$/);
    const stored = await OpenWaSettingsModel.findOne({ key: OPENWA_SETTINGS_KEY }).lean();
    expect(stored?.webhook_secret).not.toBe(foreign);
    expect(openToken(stored?.webhook_secret)).toBe(secret);
    expect(stored?.writes_per_minute).toBe(3);
    expect(await webhookSecret()).toBe(secret);
  });

  it('keeps the secret another server saved while it was replacing an unreadable one', async () => {
    await OpenWaSettingsModel.collection.insertOne({ key: OPENWA_SETTINGS_KEY, webhook_secret: sealedElsewhere() });
    const realUpdate = OpenWaSettingsModel.updateOne.bind(OpenWaSettingsModel);
    jest.spyOn(OpenWaSettingsModel, 'updateOne').mockImplementationOnce((async (filter: never, update: never) => {
      await OpenWaSettingsModel.collection.updateOne({ key: OPENWA_SETTINGS_KEY }, { $set: { webhook_secret: sealToken('the-other-server') } });
      return realUpdate(filter, update);
    }) as never);
    expect(await webhookSecret()).toBe('the-other-server');
  });

  it('lets any other storage failure through', async () => {
    jest.spyOn(OpenWaSettingsModel, 'updateOne').mockImplementationOnce((async () => {
      throw new Error('disk full');
    }) as never);
    await expect(webhookSecret()).rejects.toThrow('disk full');
  });
});
