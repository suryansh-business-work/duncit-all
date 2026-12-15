/**
 * The VobizXML a CRM call is driven by: what the lead hears, that the whole
 * call is recorded in the background, that the agent is bridged in, and that
 * a real-time AI call keeps its audio stream open.
 */
import { VOBIZ_EMPTY, VOBIZ_HANGUP, recordSessionXml, vobizAiXml, vobizBridgeXml, vobizNoticeXml, vobizPortalXml, vobizSayHangup } from '../../vobiz/vobiz.xml';

const record = { callbackUrl: 'https://s.test/vobiz/recording/1', actionUrl: 'https://s.test/vobiz/record-action/1' };
const dial = { agent: '+919800000001', callerId: '+918000000000', actionUrl: 'https://s.test/vobiz/dial/1' };

describe('vobizSayHangup / VOBIZ_EMPTY', () => {
  it('speaks the line (escaped) and hangs up', () => {
    expect(vobizSayHangup('Tom & "Jerry"')).toBe(
      '<?xml version="1.0" encoding="UTF-8"?><Response><Speak>Tom &amp; &quot;Jerry&quot;</Speak><Hangup/></Response>'
    );
    expect(VOBIZ_EMPTY).toBe('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');
  });
});

describe('recordSessionXml', () => {
  it('records the whole session in the background, past the one-minute default', () => {
    const xml = recordSessionXml(record);
    expect(xml).toContain('recordSession="true"');
    expect(xml).toContain('redirect="false"');
    expect(xml).toContain('maxLength="14400"');
    expect(xml).toContain(`callbackUrl="${record.callbackUrl}"`);
  });
});

describe('vobizPortalXml', () => {
  it('says the notice, records, transcribes both directions and dials the agent from the caller ID', () => {
    const xml = vobizPortalXml({ notice: 'This call is recorded.', record, listen: { url: 'wss://s.test/vobiz/stream?token=a&b', statusUrl: 'https://s.test/st' }, dial });
    expect(xml.indexOf('<Speak>This call is recorded.</Speak>')).toBeLessThan(xml.indexOf('<Record'));
    expect(xml).toContain('audioTrack="both"');
    expect(xml).toContain('bidirectional="false"');
    expect(xml).toContain('wss://s.test/vobiz/stream?token=a&amp;b');
    expect(xml).toContain(`<Dial callerId="${dial.callerId}" timeout="30" action="${dial.actionUrl}" method="POST"><Number>${dial.agent}</Number></Dial>`);
    expect(xml.indexOf('<Stream')).toBeLessThan(xml.indexOf('<Dial'));
  });

  it('skips the notice when nothing is recorded or transcribed', () => {
    const xml = vobizPortalXml({ notice: 'This call is recorded.', record: null, listen: null, dial });
    expect(xml).not.toContain('<Speak>');
    expect(xml).not.toContain('<Record');
    expect(xml).not.toContain('<Stream');
  });
});

describe('VOBIZ_HANGUP', () => {
  it('ends a bridged call quietly', () => {
    expect(VOBIZ_HANGUP).toBe('<?xml version="1.0" encoding="UTF-8"?><Response><Hangup/></Response>');
  });
});

describe('vobizAiXml', () => {
  it('opens a bidirectional μ-law stream that keeps the call alive', () => {
    const xml = vobizAiXml({ record, streamUrl: 'wss://s.test/vobiz/stream?token=t', statusUrl: 'https://s.test/st' });
    expect(xml).toContain('bidirectional="true"');
    expect(xml).toContain('keepCallAlive="true"');
    expect(xml).toContain('contentType="audio/x-mulaw;rate=8000"');
    expect(xml).not.toContain('audioTrack');
    expect(xml.indexOf('<Record')).toBeLessThan(xml.indexOf('<Stream'));
  });

  it('does not record when recording is off', () => {
    expect(vobizAiXml({ record: null, streamUrl: 'wss://x', statusUrl: 'https://y' })).not.toContain('<Record');
  });
});

describe('vobizBridgeXml', () => {
  const base = { to: '+919876543210', callerId: '+918071000000', actionUrl: 'https://s.test/vobiz/dial/1', callbackUrl: 'https://s.test/vobiz/dial-event/1' };

  it('dials the number with result and answer hooks, recording only from the answer', () => {
    const xml = vobizBridgeXml({ ...base, noticeUrl: 'https://s.test/vobiz/notice/1', record, listen: { url: 'wss://s.test/vobiz/stream?token=a&b', statusUrl: 'https://s.test/st' } });
    expect(xml).toContain('<Record startOnDialAnswer="true" recordSession="true"');
    expect(xml).toContain('<Stream bidirectional="false" audioTrack="both"');
    expect(xml).toContain('<Dial callerId="+918071000000" timeout="45" action="https://s.test/vobiz/dial/1" method="POST" redirect="true" callbackUrl="https://s.test/vobiz/dial-event/1" callbackMethod="POST" confirmSound="https://s.test/vobiz/notice/1">');
    expect(xml).toContain('<Number>+919876543210</Number></Dial>');
    expect(xml.indexOf('<Record')).toBeLessThan(xml.indexOf('<Dial'));
  });

  it('greets the caller first, and leaves out every hook it is not given', () => {
    const xml = vobizBridgeXml({ ...base, actionUrl: null, callbackUrl: null, noticeUrl: null, record: null, listen: null, greeting: 'Calls are recorded & kept.', ringSeconds: 30 });
    expect(xml).toContain('<Response><Speak>Calls are recorded &amp; kept.</Speak><Dial callerId="+918071000000" timeout="30">');
    expect(xml).not.toMatch(/action=|callbackUrl=|confirmSound=|<Record|<Stream/);
  });

  it('plays only the notice to the person who picked up', () => {
    expect(vobizNoticeXml('This call is recorded.')).toBe('<?xml version="1.0" encoding="UTF-8"?><Response><Speak>This call is recorded.</Speak></Response>');
  });
});
