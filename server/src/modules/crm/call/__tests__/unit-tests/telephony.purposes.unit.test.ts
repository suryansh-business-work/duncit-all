/** The purpose registry: the only place inbound webhook paths are defined. */
import { TELEPHONY_PURPOSES, absoluteUrl, isTelephonyPurpose, purposeDef, purposeDefs } from '../../telephony/purposes';

describe('telephony purposes', () => {
  it('gives each routed purpose its own answer, hangup and fallback path', () => {
    expect(purposeDef('crm_calls').paths).toEqual({
      answer: '/vobiz/inbound/crm_calls/answer',
      hangup: '/vobiz/inbound/crm_calls/hangup',
      fallback: '/vobiz/inbound/crm_calls/fallback',
    });
    expect(purposeDef('inbound_support').paths?.answer).toBe('/vobiz/inbound/inbound_support/answer');
    expect(purposeDef('ai_calls', 'otherco').paths?.hangup).toBe('/otherco/inbound/ai_calls/hangup');
  });

  it('says how each purpose handles an incoming call, and that only AI streams', () => {
    expect(purposeDefs().map((d) => [d.purpose, d.inbound, d.streams])).toEqual([
      ['crm_calls', 'ROUTE_TO_AGENT', false],
      ['ai_calls', 'AI_AGENT', true],
      ['inbound_support', 'SUPPORT_LINE', false],
      ['custom', 'NONE', false],
    ]);
  });

  it('serves no route for custom, whose URLs are typed', () => {
    expect(purposeDef('custom').paths).toBeNull();
    expect(purposeDef('custom')).not.toHaveProperty('routed');
  });

  it('accepts only known purposes', () => {
    for (const p of TELEPHONY_PURPOSES) expect(isTelephonyPurpose(p)).toBe(true);
    expect(isTelephonyPurpose('campaigns')).toBe(false);
    expect(isTelephonyPurpose(7)).toBe(false);
  });

  it('joins a path onto the base without a double slash', () => {
    expect(absoluteUrl('https://staging.server.duncit.com/', '/vobiz/inbound/crm_calls/answer')).toBe(
      'https://staging.server.duncit.com/vobiz/inbound/crm_calls/answer'
    );
  });
});
