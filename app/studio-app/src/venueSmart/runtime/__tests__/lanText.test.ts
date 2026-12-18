import { createHash } from 'node:crypto';

import {
  authorizationFor,
  parseChallenge,
  parseRtspResponse,
  rtspRequest,
  rtspUrlOf,
  takeResponse,
} from '../lan/rtsp';
import {
  elementTexts,
  hostOfXAddrs,
  parseProbeMatch,
  probeMessage,
  scopeValue,
  scopeValues,
  uniqueMatches,
} from '../lan/wsDiscovery';

/** A ProbeMatch as a Hikvision camera sends it (trimmed to what is read). */
const probeMatch = (host: string, scopes: string, xaddrs = `http://${host}/onvif/device_service`) =>
  [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<env:Envelope xmlns:env="http://www.w3.org/2003/05/soap-envelope" xmlns:d="http://schemas.xmlsoap.org/ws/2005/04/discovery">',
    '<env:Body><d:ProbeMatches><d:ProbeMatch>',
    '<d:Types>dn:NetworkVideoTransmitter tds:Device</d:Types>',
    `<d:Scopes>${scopes}</d:Scopes>`,
    `<d:XAddrs>${xaddrs}</d:XAddrs>`,
    '<d:MetadataVersion>10</d:MetadataVersion>',
    '</d:ProbeMatch></d:ProbeMatches></env:Body></env:Envelope>',
  ].join('');

const CAMERA_SCOPES =
  'onvif://www.onvif.org/type/video_encoder onvif://www.onvif.org/name/Front%20Door onvif://www.onvif.org/hardware/DS-2CD1023G0E-I';

describe('ONVIF WS-Discovery', () => {
  it('asks for video sources with a unique message id', () => {
    const probe = probeMessage('5f0e1c2a-8d3b-4f6e-9a7c-1b2d3e4f5a6b');
    expect(probe).toContain('<w:MessageID>uuid:5f0e1c2a-8d3b-4f6e-9a7c-1b2d3e4f5a6b</w:MessageID>');
    expect(probe).toContain('<d:Types>dn:NetworkVideoTransmitter</d:Types>');
    expect(probe.startsWith('<?xml')).toBe(true);
  });

  it('reads element text under any prefix, skipping closing, empty and unfinished tags', () => {
    expect(
      elementTexts('<a:Name> One </a:Name><Name>Two</Name><b:Name/><x:Other>3</x:Other>', 'Name'),
    ).toEqual(['One', 'Two']);
    expect(elementTexts('<Name attr="1">Kept</Name><Name>cut off', 'Name')).toEqual(['Kept']);
    expect(elementTexts('<Name>text<broken', 'Name')).toEqual(['text']);
    expect(elementTexts('no tags at all', 'Name')).toEqual([]);
  });

  it('takes the first IPv4 address of a device and its port, 80 when unsaid', () => {
    expect(hostOfXAddrs('http://192.168.1.64/onvif/device_service')).toEqual({
      host: '192.168.1.64',
      port: 80,
    });
    expect(
      hostOfXAddrs('https://192.168.1.9/x http://[fe80::1]/onvif http://10.0.0.7:8080/onvif'),
    ).toEqual({ host: '10.0.0.7', port: 8080 });
    expect(
      hostOfXAddrs('http://camera.local/onvif http://192.168.1.300/onvif http://192.168..1/x'),
    ).toBeNull();
  });

  it('reads scope values in order, decoded, and keeps a badly escaped one as sent', () => {
    expect(scopeValues(CAMERA_SCOPES, 'name')).toEqual(['Front Door']);
    expect(
      scopeValues('onvif://www.onvif.org/name/Gate%E0%A4 onvif://www.onvif.org/name/Back', 'name'),
    ).toEqual(['Gate%E0%A4', 'Back']);
    expect(scopeValue(CAMERA_SCOPES, 'location')).toBeNull();
    expect(scopeValue(CAMERA_SCOPES, 'hardware')).toBe('DS-2CD1023G0E-I');
  });

  it('turns an answer into a camera, named by its name, its model or its address', () => {
    expect(parseProbeMatch(probeMatch('192.168.1.64', CAMERA_SCOPES))).toEqual({
      name: 'Front Door',
      host: '192.168.1.64',
      onvifPort: 80,
      recorder: false,
    });
    expect(
      parseProbeMatch(probeMatch('192.168.1.65', 'onvif://www.onvif.org/hardware/IPC-HDW1230S'))
        ?.name,
    ).toBe('IPC-HDW1230S');
    expect(parseProbeMatch(probeMatch('192.168.1.66', ''))?.name).toBe('192.168.1.66');
  });

  it('knows a recorder by any of its types', () => {
    const recorder = (type: string) =>
      parseProbeMatch(
        probeMatch(
          '192.168.1.70',
          `onvif://www.onvif.org/type/video_encoder onvif://www.onvif.org/type/${type}`,
        ),
      )?.recorder;
    expect(recorder('Network_Video_Recorder')).toBe(true);
    expect(recorder('NVR')).toBe(true);
    expect(recorder('dvr')).toBe(true);
    expect(recorder('ptz')).toBe(false);
  });

  it('ignores answers with no usable address and lists each device once', () => {
    expect(parseProbeMatch('<d:ProbeMatch><d:Scopes>x</d:Scopes></d:ProbeMatch>')).toBeNull();
    expect(parseProbeMatch(probeMatch('cam', CAMERA_SCOPES, 'http://cam.local/onvif'))).toBeNull();
    const matches = uniqueMatches([
      probeMatch('192.168.1.64', CAMERA_SCOPES),
      'garbage',
      probeMatch('192.168.1.64', 'onvif://www.onvif.org/name/Again'),
      probeMatch('192.168.1.70', 'onvif://www.onvif.org/type/NVR'),
    ]);
    expect(matches.map((match) => [match.host, match.name])).toEqual([
      ['192.168.1.64', 'Front Door'],
      ['192.168.1.70', '192.168.1.70'],
    ]);
  });
});

describe('RTSP stream check text', () => {
  it('builds the stream address without any sign-in in it', () => {
    expect(rtspUrlOf({ host: '192.168.1.64', port: 554, path: 'Streaming/Channels/101' })).toBe(
      'rtsp://192.168.1.64:554/Streaming/Channels/101',
    );
    expect(rtspUrlOf({ host: '192.168.1.64', port: 8554, path: '/live' })).toBe(
      'rtsp://192.168.1.64:8554/live',
    );
  });

  it('writes OPTIONS and DESCRIBE requests, signed in when asked', () => {
    expect(rtspRequest('OPTIONS', 'rtsp://h:554/a', 1, null)).toBe(
      'OPTIONS rtsp://h:554/a RTSP/1.0\r\nCSeq: 1\r\nUser-Agent: VenueStudio\r\n\r\n',
    );
    expect(rtspRequest('DESCRIBE', 'rtsp://h:554/a', 3, 'Basic YWRtaW46MTIzNDU=')).toBe(
      'DESCRIBE rtsp://h:554/a RTSP/1.0\r\nCSeq: 3\r\nUser-Agent: VenueStudio\r\nAccept: application/sdp\r\nAuthorization: Basic YWRtaW46MTIzNDU=\r\n\r\n',
    );
  });

  it('reads a response status and its headers, and status 0 for anything else', () => {
    const reply = parseRtspResponse(
      'RTSP/1.0 401 Unauthorized\r\nCSeq: 2\r\nWWW-Authenticate: Digest realm="IP Camera", nonce="abc"\r\nbad line\r\n: empty\r\n\r\n',
    );
    expect(reply).toEqual({
      status: 401,
      headers: { cseq: '2', 'www-authenticate': 'Digest realm="IP Camera", nonce="abc"' },
    });
    expect(parseRtspResponse('RTSP/1.0 200 OK')).toEqual({ status: 200, headers: {} });
    expect(parseRtspResponse('HTTP/1.1 200 OK\r\n\r\n').status).toBe(0);
    expect(parseRtspResponse('RTSP/1.0 OK\r\n\r\n').status).toBe(0);
  });

  it('waits for a whole response, body included, and keeps what follows', () => {
    const sdp = 'v=0\r\no=- 1 1 IN IP4 192.168.1.64\r\n';
    const head = `RTSP/1.0 200 OK\r\nCSeq: 3\r\nContent-Length: ${sdp.length}`;
    const described = `${head}\r\n\r\n${sdp}`;
    expect(takeResponse('RTSP/1.0 200 OK\r\nCSeq: 1')).toBeNull();
    expect(takeResponse(described.slice(0, -4))).toBeNull();
    expect(takeResponse(`${described}RTSP/1.0`)).toEqual({ response: head, rest: 'RTSP/1.0' });
    expect(takeResponse('RTSP/1.0 200 OK\r\nCSeq: 1\r\n\r\nnext')).toEqual({
      response: 'RTSP/1.0 200 OK\r\nCSeq: 1',
      rest: 'next',
    });
    expect(takeResponse('RTSP/1.0 200 OK\r\nContent-Length: many\r\n\r\n')?.rest).toBe('');
  });

  it('reads a challenge scheme and its quoted parameters', () => {
    expect(
      parseChallenge(
        'Digest realm="IP Camera(C1234)", nonce="5f2b", qop="auth", stale=FALSE, =odd, junk',
      ),
    ).toEqual({
      scheme: 'digest',
      params: { realm: 'IP Camera(C1234)', nonce: '5f2b', qop: 'auth', stale: 'FALSE' },
    });
    expect(parseChallenge('Basic')).toEqual({ scheme: 'basic', params: {} });
  });
});

describe('RTSP sign-in', () => {
  const md5 = async (text: string) => createHash('md5').update(text).digest('hex');
  const base64 = (text: string) => Buffer.from(text, 'utf8').toString('base64');

  it('answers Digest with qop=auth exactly as RFC 2617 works its example', async () => {
    const header = await authorizationFor(
      'Digest realm="testrealm@host.com", qop="auth,auth-int", nonce="dcd98b7102dd2f0e8b11d0f600bfb0c093", opaque="5ccc069c403ebaf9f0171e9517f40e41"',
      { username: 'Mufasa', password: 'Circle Of Life' },
      { method: 'GET', url: '/dir/index.html' },
      { md5, base64, cnonce: '0a4f113b' },
    );
    expect(header).toBe(
      'Digest username="Mufasa", realm="testrealm@host.com", nonce="dcd98b7102dd2f0e8b11d0f600bfb0c093", uri="/dir/index.html", response="6629fae49393a05397450978507c4ef1", qop=auth, nc=00000001, cnonce="0a4f113b", opaque="5ccc069c403ebaf9f0171e9517f40e41"',
    );
  });

  it('answers Digest without qop the RFC 2069 way', async () => {
    const credentials = { username: 'admin', password: 'Venue#2026' };
    const url = 'rtsp://192.168.1.64:554/Streaming/Channels/101';
    const header = await authorizationFor(
      'Digest realm="IP Camera", nonce="4b2f1a"',
      credentials,
      { method: 'DESCRIBE', url },
      { md5, base64, cnonce: 'c0ffee' },
    );
    const ha1 = await md5('admin:IP Camera:Venue#2026');
    const ha2 = await md5(`DESCRIBE:${url}`);
    expect(header).toBe(
      `Digest username="admin", realm="IP Camera", nonce="4b2f1a", uri="${url}", response="${await md5(`${ha1}:4b2f1a:${ha2}`)}"`,
    );
  });

  it('answers Basic, and nothing for a scheme or a challenge it cannot use', async () => {
    const crypto = { md5, base64, cnonce: 'c0ffee' };
    const credentials = { username: 'admin', password: '12345' };
    const request = { method: 'DESCRIBE', url: 'rtsp://h/a' };
    await expect(authorizationFor('Basic realm="cam"', credentials, request, crypto)).resolves.toBe(
      'Basic YWRtaW46MTIzNDU=',
    );
    await expect(
      authorizationFor('Bearer token', credentials, request, crypto),
    ).resolves.toBeNull();
    await expect(
      authorizationFor('Digest realm="cam"', credentials, request, crypto),
    ).resolves.toBeNull();
    await expect(
      authorizationFor('Digest nonce="n"', credentials, request, crypto),
    ).resolves.toBeNull();
  });
});
