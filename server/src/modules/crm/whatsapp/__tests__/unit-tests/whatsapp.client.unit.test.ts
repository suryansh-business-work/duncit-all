import { createWaClientWithKeys, waClientTimings, waitsForQr, type WaClient } from '../../whatsapp.client';

/** What the gateway client makes of an answer that is empty, too big, or cannot be read. */
const realFetch = global.fetch;
const fallbackMs = waClientTimings.retryFallbackMs;
let client: WaClient;

const answerWith = (res: () => Response) => {
  global.fetch = jest.fn(async () => res()) as typeof fetch;
};
const answerJson = (body: unknown) => answerWith(() => new Response(JSON.stringify(body), { status: 200 }));

beforeEach(() => {
  waClientTimings.retryFallbackMs = 0;
  client = createWaClientWithKeys('https://wa.test', ['k']);
});
afterEach(() => {
  global.fetch = realFetch;
  waClientTimings.retryFallbackMs = fallbackMs;
});

describe('waitsForQr', () => {
  it('is true only while the session asks somebody to scan', () => {
    expect(['qr_ready', 'SCAN_QR_CODE', 'ready', 'authenticating', '', null, undefined].map(waitsForQr)).toEqual([true, true, false, false, false, false, false]);
  });
});

describe('lists and lookups', () => {
  it('reads nothing out of an answer that is not the list it should be', async () => {
    answerJson({ message: 'odd' });
    expect(await client.listGroupsWithMembers('s1')).toEqual([]);
    expect(await client.history('s1', 'a@c.us', 50)).toEqual([]);
    expect(await client.messagesSince('s1', 0, 0)).toEqual([]);
    expect(await client.resolvePhone('s1', '1@lid')).toBeNull();
    expect(await client.profilePicture('s1', 'a@c.us')).toBeNull();
    expect(await client.checkNumber('s1', '919811112222')).toBe(false);
  });

  it('hands over what the gateway does say', async () => {
    answerJson([{ id: 'g1@g.us' }]);
    expect(await client.listGroupsWithMembers('s1')).toEqual([{ id: 'g1@g.us' }]);
    expect(await client.history('s1', 'a@c.us', 50)).toEqual([{ id: 'g1@g.us' }]);
    answerJson({ messages: [{ waMessageId: 'm1' }], phone: '919811112222', url: 'https://pps.whatsapp.net/x.jpg', exists: true });
    expect(await client.messagesSince('s1', 0, 0)).toEqual([{ waMessageId: 'm1' }]);
    expect(await client.resolvePhone('s1', '1@lid')).toBe('919811112222');
    expect(await client.profilePicture('s1', 'a@c.us')).toBe('https://pps.whatsapp.net/x.jpg');
    expect(await client.checkNumber('s1', '919811112222')).toBe(true);
  });

  it.each(['120363000000000011@g.us', '120363000000000022@g.us'])('sends the picture address for %s, its JID encoded in the path', async (jid) => {
    answerJson({ success: true });

    await client.setGroupPicture('s1', jid, 'https://server.example.test/media/a b.png');

    expect(global.fetch).toHaveBeenCalledWith(
      `https://wa.test/api/sessions/s1/groups/${jid.replace('@', '%40')}/picture`,
      expect.objectContaining({ method: 'PUT', body: JSON.stringify({ url: 'https://server.example.test/media/a b.png' }) })
    );
  });

  it('still names the call and its status when the refusal cannot be read', async () => {
    answerWith(() => {
      const res = new Response('x', { status: 502 });
      jest.spyOn(res, 'text').mockRejectedValue(new Error('cut off'));
      return res;
    });
    await expect(client.getGroup('s1', 'g1@g.us')).rejects.toThrow(/OpenWA GET \/sessions\/s1\/groups\/g1@g\.us failed \(502\)/);
  });

  it('answers a refusal as BAD_GATEWAY in the gateway’s words, not as an internal error', async () => {
    answerWith(() => new Response(JSON.stringify({ message: 'Session is not started' }), { status: 400 }));

    await expect(client.checkNumber('s1', '919811112222')).rejects.toMatchObject({
      message: 'OpenWA GET /sessions/s1/contacts/check/919811112222 failed (400): Session is not started',
      extensions: { code: 'BAD_GATEWAY' },
    });
  });
});

describe('media', () => {
  it('hands over a file, as bytes of no known kind when the gateway names none', async () => {
    answerWith(() => {
      const res = new Response('bytes', { status: 200 });
      res.headers.delete('content-type');
      return res;
    });
    expect(await client.messageMedia('s1', 'a@c.us', 'm1')).toEqual({ mime_type: 'application/octet-stream', base64: Buffer.from('bytes').toString('base64') });
  });

  it('refuses a file past the size a browser is handed', async () => {
    answerWith(() => new Response(Buffer.alloc(16 * 1024 * 1024 + 1), { status: 200, headers: { 'content-type': 'video/mp4' } }));
    await expect(client.messageMedia('s1', 'a@c.us', 'm1')).rejects.toThrow('This file is too large to open here.');
  });
});
