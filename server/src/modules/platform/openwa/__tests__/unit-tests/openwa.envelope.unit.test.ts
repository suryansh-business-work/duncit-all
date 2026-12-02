import { capabilityByOp } from '../../capabilities/registry';
import { EMPTY_SCOPE, capabilityRef, codeForStatus, failure, reasonForStatus } from '../../openwa.envelope';

/** The evidence an OpenWA answer carries when it failed, and what a gateway refusal means. */
describe('failure', () => {
  it('is an unverified error with no data, live false, its message as the only reason by default', () => {
    const evidence = failure('NOT_FOUND', 'Gone.');
    expect(evidence).toMatchObject({
      status: 'ERROR',
      verification: 'UNVERIFIED',
      source: 'OPENWA_LIVE',
      live: false,
      timezone: 'UTC',
      scope: EMPTY_SCOPE,
      capability: null,
      evidence_ids: [],
      page: null,
      error: { code: 'NOT_FOUND', message: 'Gone.', http_status: null },
      reasons: ['Gone.'],
      data: null,
    });
    expect(Number.isNaN(Date.parse(evidence.synced_at))).toBe(false);
  });

  it('calls an engine refusal UNSUPPORTED, never UNVERIFIED', () => {
    expect(failure('ENGINE_UNSUPPORTED', 'No.').verification).toBe('UNSUPPORTED');
  });

  it('keeps the scope, capability, source, reasons, ids and HTTP status it is given', () => {
    const scope = { account_id: 'a1', account_phone: '919811112222', chat_id: 'g@g.us', chat_kind: 'GROUP' };
    const capability = { op: 'X', tool: 'openwa_x', access: 'READ', engines: 'both', engine: null, supported: null };
    const evidence = failure('RATE_LIMITED', 'Slow down.', {
      scope,
      capability,
      source: 'DUNCIT_REGISTRY',
      live: true,
      reasons: ['one', 'two'],
      evidence_ids: ['audit:1'],
      http_status: 429,
    });
    expect(evidence).toMatchObject({ scope, capability, source: 'DUNCIT_REGISTRY', live: true, reasons: ['one', 'two'], evidence_ids: ['audit:1'] });
    expect(evidence.error).toEqual({ code: 'RATE_LIMITED', message: 'Slow down.', http_status: 429 });
  });
});

describe('capabilityRef', () => {
  it('names the capability with the engine the gateway runs and whether it can do it', () => {
    const send = capabilityByOp('MessageController_sendText');
    expect(send && capabilityRef(send, 'baileys', true)).toEqual({
      op: 'MessageController_sendText',
      tool: 'openwa_message_send_text',
      access: 'WRITE',
      engines: 'both',
      engine: 'baileys',
      supported: true,
    });
  });
});

describe('codeForStatus', () => {
  it.each([
    [400, 'INVALID_INPUT'],
    [422, 'INVALID_INPUT'],
    [401, 'GATEWAY_REFUSED_KEY'],
    [403, 'GATEWAY_REFUSED_KEY'],
    [404, 'NOT_FOUND'],
    [409, 'CONFLICT'],
    [429, 'RATE_LIMITED'],
    [501, 'ENGINE_UNSUPPORTED'],
    [502, 'GATEWAY_UNREACHABLE'],
    [503, 'GATEWAY_UNREACHABLE'],
    [504, 'GATEWAY_UNREACHABLE'],
    [500, 'GATEWAY_ERROR'],
    [418, 'GATEWAY_ERROR'],
  ])('maps HTTP %i to %s', (status, code) => {
    expect(codeForStatus(status)).toBe(code);
  });
});

describe('reasonForStatus', () => {
  it('says a 404 record may still exist on WhatsApp, never that it does not', () => {
    expect(reasonForStatus(404, null)).toBe('The gateway does not hold this record. It may still exist on WhatsApp but cannot be reached from this account.');
  });

  it('adds the gateway’s own words when it gave any', () => {
    expect(reasonForStatus(409, 'Session is starting')).toBe(
      'The account is not ready for this right now (it may be linking or reconnecting). The gateway said: Session is starting'
    );
  });

  it.each([
    [501, 'The WhatsApp engine the gateway runs cannot do this.'],
    [429, 'The gateway is pacing requests; try again shortly.'],
    [403, "The gateway refused the server's key. Ask the Tech team to check OpenWA."],
    [422, 'The gateway refused the input.'],
    [503, 'The gateway could not answer (HTTP 503).'],
    [500, 'The gateway could not answer (HTTP 500).'],
  ])('explains HTTP %i in words a person reads', (status, words) => {
    expect(reasonForStatus(status, null)).toBe(words);
  });
});
