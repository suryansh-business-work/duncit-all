import { openGatewayKey } from '../../whatsapp.gateway';
import { whatsappService } from '../../whatsapp.service';
import { mapSessionStatus } from '../../whatsapp.client';
import { waExtractTimings } from '../../whatsapp.extract';

type Handler = (url: string, init: { method?: string }) => { status: number; body: unknown };

function setFetch(handler: Handler) {
  global.fetch = jest.fn(async (url: unknown, init: unknown) => {
    const { status, body } = handler(String(url), (init as { method?: string }) ?? {});
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
      text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
    } as Response;
  }) as typeof fetch;
}

const realFetch = global.fetch;
afterEach(() => {
  global.fetch = realFetch;
  jest.restoreAllMocks();
});

describe('whatsappService integration (bug WA-LeadGen P3)', () => {
  it('stores config and never leaks the API key through the connection getter', async () => {
    const conn = await whatsappService.saveConfig({
      base_url: 'https://open-wa-server.duncit.com',
      api_key: 'secret-key',
      session_id: 'duncit-crm',
    });
    expect(conn.api_key).not.toContain('secret-key');
    expect(openGatewayKey(conn.api_key)).toBe('secret-key');
    expect(conn.session_id).toBe('duncit-crm');
    const fresh = await whatsappService.getConnection();
    expect(fresh.base_url).toBe('https://open-wa-server.duncit.com');
  });

  it('generateApiKey mints a dedicated key from the master and saves it', async () => {
    setFetch((url, init) => {
      if (init.method === 'POST' && url.endsWith('/auth/api-keys')) {
        return { status: 200, body: { apiKey: 'gen-key-xyz', name: 'Duncit CRM', role: 'admin' } };
      }
      return { status: 200, body: {} };
    });
    const res = await whatsappService.generateApiKey({
      base_url: 'https://wa.test',
      master_key: 'master-123',
    });
    expect(res.api_key).toBe('gen-key-xyz');
    expect(openGatewayKey(res.connection.api_key)).toBe('gen-key-xyz');
  });

  it('generateApiKey needs the gateway URL + master key', async () => {
    await expect(
      whatsappService.generateApiKey({ base_url: '', master_key: '' })
    ).rejects.toThrow(/master/i);
  });

  it('connect() creates a session, persists its gateway id (UUID) and starts it', async () => {
    await whatsappService.saveConfig({ base_url: 'https://wa.test', api_key: 'k' });
    const calls: string[] = [];
    setFetch((url, init) => {
      calls.push(`${init.method} ${url}`);
      if (init.method === 'GET' && url.endsWith('/sessions')) return { status: 200, body: [] }; // none yet
      if (init.method === 'POST' && url.endsWith('/sessions')) return { status: 200, body: { id: 'uuid-123', name: 'duncit-crm' } };
      return { status: 200, body: {} }; // start
    });
    const conn = await whatsappService.connect();
    expect(conn.status).toBe('CONNECTING');
    expect(conn.session_id).toBe('uuid-123');
    // start must use the resolved UUID, not the name.
    expect(calls.some((c) => c.includes('/sessions/uuid-123/start'))).toBe(true);
  });

  it('connect() reuses the existing session id found by name (no duplicate create)', async () => {
    await whatsappService.saveConfig({ base_url: 'https://wa.test', api_key: 'k' });
    const calls: string[] = [];
    setFetch((url, init) => {
      calls.push(`${init.method} ${url}`);
      if (init.method === 'GET' && url.endsWith('/sessions')) {
        return { status: 200, body: [{ id: 'uuid-existing', name: 'duncit-crm' }] };
      }
      return { status: 200, body: {} }; // start
    });
    const conn = await whatsappService.connect();
    expect(conn.session_id).toBe('uuid-existing');
    expect(conn.status).toBe('CONNECTING');
    expect(calls.some((c) => c.startsWith('POST') && c.endsWith('/sessions'))).toBe(false); // no create
    expect(calls.some((c) => c.includes('/sessions/uuid-existing/start'))).toBe(true);
  });

  it('routes gateway calls through OPENWA_INTERNAL_URL, ignoring the public base_url', async () => {
    await whatsappService.saveConfig({ base_url: 'https://open-wa-server.duncit.com', api_key: 'k' });
    const prev = process.env.OPENWA_INTERNAL_URL;
    process.env.OPENWA_INTERNAL_URL = 'http://open-wa:2024';
    const urls: string[] = [];
    setFetch((url) => {
      urls.push(url);
      return { status: 200, body: { status: 'READY' } };
    });
    try {
      await whatsappService.refreshStatus();
      expect(urls.length).toBeGreaterThan(0);
      expect(urls.every((u) => u.startsWith('http://open-wa:2024/api'))).toBe(true);
      expect(urls.some((u) => u.includes('duncit.com'))).toBe(false);
    } finally {
      if (prev === undefined) delete process.env.OPENWA_INTERNAL_URL;
      else process.env.OPENWA_INTERNAL_URL = prev;
    }
  });

  it('sends the stored key first and falls back to OPENWA_API_MASTER_KEY when the gateway rejects it (401)', async () => {
    await whatsappService.saveConfig({ base_url: 'https://wa.test', api_key: 'stored-key' });
    const prev = process.env.OPENWA_API_MASTER_KEY;
    process.env.OPENWA_API_MASTER_KEY = 'master-xyz-0123456789-0123456789-abcd';
    const sentKeys: (string | undefined)[] = [];
    setFetch((_url, init) => {
      const key = (init as { headers?: Record<string, string> }).headers?.['X-API-Key'];
      sentKeys.push(key);
      if (key === 'stored-key') return { status: 401, body: { message: 'Invalid API key' } };
      return { status: 200, body: { status: 'READY' } };
    });
    try {
      const conn = await whatsappService.refreshStatus();
      expect(sentKeys).toEqual(['stored-key', 'master-xyz-0123456789-0123456789-abcd']);
      expect(conn.status).toBe('CONNECTED');
    } finally {
      if (prev === undefined) delete process.env.OPENWA_API_MASTER_KEY;
      else process.env.OPENWA_API_MASTER_KEY = prev;
    }
  });

  it('parses gateway error bodies into a readable message (no raw JSON)', async () => {
    await whatsappService.saveConfig({ base_url: 'https://wa.test', api_key: 'k' });
    setFetch(() => ({ status: 401, body: { message: 'Invalid API key', error: 'Unauthorized', statusCode: 401 } }));
    const conn = await whatsappService.refreshStatus();
    expect(conn.status).toBe('ERROR');
    expect(conn.last_error).toContain('Invalid API key');
    expect(conn.last_error).not.toContain('statusCode');
  });

  it('refreshStatus() maps a READY session to CONNECTED and stores the phone', async () => {
    await whatsappService.saveConfig({ base_url: 'https://wa.test', api_key: 'k' });
    setFetch(() => ({ status: 200, body: { status: 'READY', phone: '628123', lastError: null } }));
    const conn = await whatsappService.refreshStatus();
    expect(conn.status).toBe('CONNECTED');
    expect(conn.phone).toBe('628123');
    expect(conn.connected_at).toBeTruthy();
  });

  it('refreshStatus() maps a missing session (404) to DISCONNECTED, not ERROR', async () => {
    await whatsappService.saveConfig({ base_url: 'https://wa.test', api_key: 'k' });
    setFetch(() => ({ status: 404, body: { message: "Session with id 'duncit-crm' not found" } }));
    const conn = await whatsappService.refreshStatus();
    expect(conn.status).toBe('DISCONNECTED');
    expect(conn.last_error).toBeNull();
  });

  it('qr() returns DISCONNECTED when no session exists yet (404)', async () => {
    await whatsappService.saveConfig({ base_url: 'https://wa.test', api_key: 'k' });
    setFetch(() => ({ status: 404, body: { message: 'not found' } }));
    const res = await whatsappService.qr();
    expect(res).toEqual({ qr_code: null, status: 'DISCONNECTED' });
  });

  it('qr() keeps polling (CONNECTING) while the QR is not ready yet (400)', async () => {
    await whatsappService.saveConfig({ base_url: 'https://wa.test', api_key: 'k' });
    setFetch(() => ({ status: 400, body: { message: 'QR code is not ready yet. Please wait...' } }));
    const res = await whatsappService.qr();
    expect(res).toEqual({ qr_code: null, status: 'CONNECTING' });
  });

  it('qr() returns the QR data url once the gateway has it', async () => {
    await whatsappService.saveConfig({ base_url: 'https://wa.test', api_key: 'k' });
    setFetch(() => ({ status: 200, body: { qrCode: 'data:image/png;base64,abc', status: 'QR_READY' } }));
    const res = await whatsappService.qr();
    expect(res).toEqual({ qr_code: 'data:image/png;base64,abc', status: 'CONNECTING' });
  });

  it('refreshStatus() records ERROR when the gateway is unreachable', async () => {
    await whatsappService.saveConfig({ base_url: 'https://wa.test', api_key: 'k' });
    setFetch(() => ({ status: 500, body: 'boom' }));
    const conn = await whatsappService.refreshStatus();
    expect(conn.status).toBe('ERROR');
    expect(conn.last_error).toContain('500');
  });

  it('refreshStatus() is a no-op without config', async () => {
    await whatsappService.saveConfig({ base_url: '', api_key: '' });
    const conn = await whatsappService.refreshStatus();
    expect(conn.status).toBe('DISCONNECTED');
  });

  it('qr() returns the data URL + mapped status', async () => {
    await whatsappService.saveConfig({ base_url: 'https://wa.test', api_key: 'k' });
    setFetch(() => ({ status: 200, body: { qrCode: 'data:image/png;base64,AAA', status: 'QR_READY' } }));
    const res = await whatsappService.qr();
    expect(res.qr_code).toBe('data:image/png;base64,AAA');
    expect(res.status).toBe('CONNECTING');
  });

  it('disconnect() marks DISCONNECTED', async () => {
    await whatsappService.saveConfig({ base_url: 'https://wa.test', api_key: 'k' });
    setFetch(() => ({ status: 200, body: {} }));
    const conn = await whatsappService.disconnect();
    expect(conn.status).toBe('DISCONNECTED');
  });
});

/** The background runner is fire-and-forget; wait until its job has ended. */
async function waitForJob(data: { extractionStatus: () => Promise<{ status?: string } | null> }) {
  for (let i = 0; i < 100; i += 1) {
    if ((await data.extractionStatus())?.status !== 'RUNNING') return;
    await new Promise((r) => setTimeout(r, 30));
  }
}

describe('whatsappData sync + cache + leads (WA-LeadGen P4/P5)', () => {
  const groups = [
    { id: 'comm1@g.us', name: 'Pune Community' },
    { id: 'g1@g.us', name: 'Runners', linkedParentJID: 'comm1@g.us' },
    { id: 'g2@g.us', name: 'Foodies' },
  ];
  const contacts = [
    { id: { _serialized: '919811112222@c.us', user: '919811112222' }, number: '919811112222', name: 'Asha', isBusiness: false },
    { id: '919833334444@c.us', pushname: 'Bob' },
    { id: '12345@c.us', number: '12345', name: 'Too Short' }, // invalid phone → counted invalid
    { id: '120@g.us', name: 'a group, skipped' },
  ];

  function syncFetch() {
    setFetch((url) => {
      if (url.includes('/contacts?')) return { status: 200, body: contacts };
      if (/\/groups\/[^/?]+$/.test(url)) return { status: 200, body: { participants: [{ id: '919855556666@c.us' }, { id: '919811112222@c.us' }] } };
      if (url.includes('/groups?')) return { status: 200, body: groups };
      return { status: 200, body: {} };
    });
  }

  // Collections are wiped per-test, so configure + (re)fetch each time.
  beforeEach(async () => {
    Object.assign(waExtractTimings, { groupFetchMs: 0, historyMs: 0 });
    await whatsappService.saveConfig({ base_url: 'https://wa.test', api_key: 'k' });
    syncFetch();
  });

  it('syncs communities, groups and contacts without creating a single lead', async () => {
    const { whatsappData } = await import('../../whatsapp.data');
    const res = await whatsappData.sync();
    expect(res.communities).toBe(1);
    expect(res.groups).toBe(2); // g1 + g2 (comm1 is a community parent, not a group)
    expect(res.valid).toBe(3); // Asha + Bob + a member read from a group the page held none for
    expect(res.invalid).toBe(2); // the 5-digit number + the @g.us entry
    expect(res.leads_created).toBe(0);

    expect((await whatsappData.listCommunities()).items).toHaveLength(1);
    expect((await whatsappData.listGroups()).items).toHaveLength(2);
    expect((await whatsappData.listGroups({ community_jid: 'comm1@g.us' })).items).toHaveLength(1);
    expect((await whatsappData.listContacts()).items).toHaveLength(3);
    expect((await whatsappData.listUserLeads()).total).toBe(0);

    // Re-sync: the same people, never twice.
    await whatsappData.sync();
    expect((await whatsappData.listContacts()).total).toBe(3);
    expect((await whatsappData.listUserLeads()).total).toBe(0);
  });

  it('sync() throws a combined error when both groups and contacts fail', async () => {
    const { whatsappData } = await import('../../whatsapp.data');
    setFetch((url) => {
      if (url.includes('/contacts?') || url.includes('/groups?')) {
        return { status: 400, body: { message: 'Session is not ready' } };
      }
      return { status: 200, body: {} };
    });
    await expect(whatsappData.sync()).rejects.toThrow(/not ready/i);
  });

  it('clean() removes invalid-phone leads + contacts', async () => {
    const { whatsappData } = await import('../../whatsapp.data');
    const { WaUserLeadModel, WaContactModel } = await import('../../whatsapp.model');
    await WaUserLeadModel.create([
      { connection_key: 'default', phone: '919811112222' },
      { connection_key: 'default', phone: '123' },
    ]);
    await WaContactModel.create([
      { connection_key: 'default', contact_jid: 'a@c.us', phone: '919811112222' },
      { connection_key: 'default', contact_jid: 'b@c.us', phone: 'junk' },
    ]);
    const res = await whatsappData.clean();
    expect(res.removed_invalid).toBe(1);
    expect(res.removed_contacts).toBe(1);
    expect(res.remaining).toBe(1);
  });

  it('updateLead() edits the name and re-validates a new phone', async () => {
    const { whatsappData } = await import('../../whatsapp.data');
    const { WaUserLeadModel } = await import('../../whatsapp.model');
    const created = await WaUserLeadModel.create({ connection_key: 'default', phone: '919811112222', name: 'Old' });
    const updated = await whatsappData.updateLead(String(created._id), { name: 'New Name', phone: '+91 98000-00001' });
    expect(updated?.name).toBe('New Name');
    expect(updated?.phone).toBe('919800000001');
    await expect(
      whatsappData.updateLead(String(created._id), { phone: '123' })
    ).rejects.toThrow(/phone/i);
  });

  it('deleteLead() removes one and deleteLeads() bulk-removes by id', async () => {
    const { whatsappData } = await import('../../whatsapp.data');
    const { WaUserLeadModel } = await import('../../whatsapp.model');
    const [a, b, c] = await WaUserLeadModel.create([
      { connection_key: 'default', phone: '919800000001' },
      { connection_key: 'default', phone: '919800000002' },
      { connection_key: 'default', phone: '919800000003' },
    ]);
    expect(await whatsappData.deleteLead(String(a._id))).toBe(true);
    expect(await whatsappData.deleteLeads([String(b._id), String(c._id)])).toBe(2);
    expect(await whatsappData.deleteLeads([])).toBe(0);
    expect((await whatsappData.listUserLeads()).total).toBe(0);
  });

  it('cancelExtraction() marks the running job CANCELLED', async () => {
    const { whatsappData } = await import('../../whatsapp.data');
    const { WaExtractionJobModel } = await import('../../whatsapp.model');
    await WaExtractionJobModel.create({ connection_key: 'default', status: 'RUNNING' });
    const job = await whatsappData.cancelExtraction();
    expect(job?.status).toBe('CANCELLED');
  });

  it('keeps a live-read group member as a contact of the group and its community, not as a lead', async () => {
    const { whatsappData } = await import('../../whatsapp.data');
    await whatsappData.sync(); // populate the group + community first
    const members = await whatsappData.groupMembers('g1@g.us');
    expect(members.map((m) => m.phone).sort()).toEqual(['919811112222', '919855556666']);
    const [member] = (await whatsappData.listContacts({ search: '919855556666' })).items;
    expect(member.groups).toContainEqual({ jid: 'g1@g.us', name: 'Runners', community_name: 'Pune Community', is_admin: false });
    expect(member.communities[0].jid).toBe('comm1@g.us');
    expect((await whatsappData.listUserLeads()).total).toBe(0);
  });

  it('searches leads by name/phone', async () => {
    const { whatsappData } = await import('../../whatsapp.data');
    await whatsappData.createLead({ phone: '919811112222', name: 'Asha' });
    await whatsappData.createLead({ phone: '919833334444', name: 'Bob' });
    expect((await whatsappData.listUserLeads({ search: 'asha' })).items.map((l: { phone: string }) => l.phone)).toEqual(['919811112222']);
    expect((await whatsappData.listUserLeads({ search: '3333' })).total).toBe(1);
  });

  it('runs a background extraction job and reports progress + stats', async () => {
    const { whatsappData } = await import('../../whatsapp.data');
    const job = await whatsappData.startExtraction();
    expect(String((job as { status?: string }).status)).toBe('RUNNING');
    // The runner is fire-and-forget; wait for it to settle, then check the job.
    await waitForJob(whatsappData);
    const done = await whatsappData.extractionStatus();
    expect(done?.status).toBe('DONE');
    expect(done?.valid).toBe(3);
    expect(done?.leads_created).toBe(0);
    const stats = await whatsappData.stats();
    expect(stats.total_leads).toBe(0);
    expect(stats.total_communities).toBe(1);
  });
});

describe('whatsapp manual leads + Excel (WA-LeadGen P5)', () => {
  it('creates a manual lead, normalising the phone', async () => {
    const { whatsappData } = await import('../../whatsapp.data');
    const lead = await whatsappData.createLead({ phone: '+91 98765-43210', name: 'Manual Guy' });
    expect(lead?.phone).toBe('919876543210');
    expect(lead?.source_account).toBe('Manual');
  });

  it('rejects a manual lead without a usable phone', async () => {
    const { whatsappData } = await import('../../whatsapp.data');
    await expect(whatsappData.createLead({ phone: 'abc' })).rejects.toThrow(/phone/i);
  });

  it('round-trips an Excel export → import and upserts leads', async () => {
    const { whatsappData } = await import('../../whatsapp.data');
    const { buildLeadsWorkbook, parseLeadsWorkbook } = await import('../../whatsapp.excel');
    const b64 = buildLeadsWorkbook([{ phone: '919812345678', name: 'Excel Guy' }]);
    expect(typeof b64).toBe('string');
    expect(b64.length).toBeGreaterThan(0);
    const rows = parseLeadsWorkbook(b64);
    expect(rows).toEqual([{ phone: '919812345678', name: 'Excel Guy' }]);
    const res = await whatsappData.importLeads(rows);
    expect(res.imported).toBe(1);
    const found = (await whatsappData.listUserLeads({ search: '919812345678' })).items;
    expect(found.some((l) => l.phone === '919812345678')).toBe(true);
  });

  it('skips invalid rows + counts duplicates on import', async () => {
    const { whatsappData } = await import('../../whatsapp.data');
    const res = await whatsappData.importLeads([
      { phone: '', name: 'no phone' },
      { phone: '12345', name: 'too short' },
      { phone: '919800000000', name: 'ok' },
    ]);
    expect(res).toEqual({ imported: 1, duplicates: 0, skipped: 2 });
  });
});

describe('normalizePhone', () => {
  it('accepts E.164-shaped numbers (8–15 digits) and strips formatting', async () => {
    const { normalizePhone } = await import('../../whatsapp.phone');
    expect(normalizePhone('+91 98765-43210')).toEqual({ valid: true, phone: '919876543210' });
    expect(normalizePhone('628111222333')).toEqual({ valid: true, phone: '628111222333' });
  });

  it('rejects junk: too short/long, leading zero, all-same, non-numeric', async () => {
    const { normalizePhone } = await import('../../whatsapp.phone');
    expect(normalizePhone('12345').valid).toBe(false);
    expect(normalizePhone('0123456789').valid).toBe(false);
    expect(normalizePhone('0000000000').valid).toBe(false);
    expect(normalizePhone('abc').valid).toBe(false);
    expect(normalizePhone('1234567890123456').valid).toBe(false);
  });
});

describe('mapSessionStatus', () => {
  it('maps gateway statuses to coarse states', () => {
    expect(mapSessionStatus('READY')).toBe('CONNECTED');
    expect(mapSessionStatus('QR_READY')).toBe('CONNECTING');
    expect(mapSessionStatus('FAILED')).toBe('ERROR');
    expect(mapSessionStatus('whatever')).toBe('DISCONNECTED');
    expect(mapSessionStatus(null)).toBe('DISCONNECTED');
  });
});
