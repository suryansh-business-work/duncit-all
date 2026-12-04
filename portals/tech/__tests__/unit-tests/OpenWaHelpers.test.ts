/**
 * Tech › OpenWA, the rules under the pages: labels, the filter and form schemas, what each form sends,
 * and the arguments a capability is prefilled with. The key comes back with its vars, so a label names
 * the copy it shows.
 */
import { describe, expect, it } from 'vitest';
import {
  accessLabel,
  accountOptions,
  capabilityStatusLabel,
  directionLabel,
  flagLabel,
  isoOf,
  prettyJson,
  stateLabel,
  verificationLabel,
  viaLabel,
} from '../../src/pages/openwa/shared';
import { orUndefined, untilAfterSince } from '../../src/pages/openwa/filters';
import { CHAT_HISTORY_DEFAULTS, FIRST_ACCOUNT, makeChatHistorySchema, toHistoryInput } from '../../src/pages/openwa/chats/chat-history.types';
import { EVENTS_FILTER_DEFAULTS, makeEventsFilterSchema, toEventFilter } from '../../src/pages/openwa/events/events-filter.types';
import { AUDIT_FILTER_DEFAULTS, makeAuditFilterSchema, toAuditFilter } from '../../src/pages/openwa/audit/audit-filter.types';
import { COVERAGE_FILTER_DEFAULTS, makeCoverageFilterSchema, toCoverageFilter } from '../../src/pages/openwa/capability-coverage/coverage-filter.types';
import { exampleInput, INPUT_MAX, makeRunCapabilitySchema, REASON_MAX } from '../../src/pages/openwa/run/run-capability.types';
import { roleLabel } from '../../src/pages/openwa/settings/openwa-settings.types';

const t = ((key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key} ${JSON.stringify(options.vars)}` : key)) as never;
const SINCE = new Date('2026-12-01T10:00:00.000Z');
const UNTIL = new Date('2026-12-02T10:00:00.000Z');
const issues = (result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
  result.success ? [] : (result.error?.issues ?? []).map((issue) => `${issue.path.join('.')}: ${issue.message}`);

describe('the labels', () => {
  it('names every verdict, and UNVERIFIED as could-not-be-read', () => {
    expect(['VERIFIED', 'PARTIALLY_VERIFIED', 'UNVERIFIED', 'UNSUPPORTED', 'NO_DATA'].map((v) => verificationLabel(v, t))).toEqual([
      'openwa.verification.verified', 'openwa.verification.partial', 'openwa.verification.unverified', 'openwa.verification.unsupported', 'openwa.verification.noData',
    ]);
  });

  it('shows a value it does not know as it came, and nothing for none', () => {
    expect(verificationLabel('LATER', t)).toBe('LATER');
    expect(verificationLabel(null, t)).toBe('');
    expect(accessLabel(undefined, t)).toBe('');
    expect(stateLabel('CONNECTED', t)).toBe('CONNECTED');
  });

  it('names statuses, access levels, states, channels and directions', () => {
    expect(['IMPLEMENTED', 'EXISTING', 'EXCLUDED', 'UNASSESSED'].map((v) => capabilityStatusLabel(v, t))).toEqual([
      'openwa.capabilityStatus.implemented', 'openwa.capabilityStatus.existing', 'openwa.capabilityStatus.excluded', 'openwa.capabilityStatus.unassessed',
    ]);
    expect(['READ', 'WRITE', 'DESTRUCTIVE'].map((v) => accessLabel(v, t))).toEqual(['openwa.access.read', 'openwa.access.write', 'openwa.access.destructive']);
    expect(['OK', 'WARN', 'FAIL', 'REFUSED', 'FAILED', 'CREATED', 'UPDATED', 'REGISTERED', 'NOT_CONFIGURED'].map((v) => stateLabel(v, t))).toEqual([
      'openwa.state.ok', 'openwa.state.warn', 'openwa.state.fail', 'openwa.state.refused', 'openwa.state.failed', 'openwa.state.created', 'openwa.state.updated', 'openwa.state.registered', 'openwa.state.notConfigured',
    ]);
    expect(['PORTAL', 'MCP', 'SYSTEM'].map((v) => viaLabel(v, t))).toEqual(['openwa.via.portal', 'openwa.via.mcp', 'openwa.via.system']);
    expect([directionLabel('IN', t), directionLabel('OUT', t)]).toEqual(['openwa.direction.in', 'openwa.direction.out']);
    expect(['TECH_MANAGER', 'CRM_MANAGER', 'COMMUNICATIONS_MANAGER', 'NEW_SEAT'].map((role) => roleLabel(role, t))).toEqual([
      'openwa.settings.roleTech', 'openwa.settings.roleCrm', 'openwa.settings.roleCommunications', 'NEW_SEAT',
    ]);
  });

  it('says unknown for a flag nobody reported', () => {
    expect([flagLabel(true, t), flagLabel(false, t), flagLabel(null, t), flagLabel(undefined, t)]).toEqual(['openwa.yes', 'openwa.no', 'openwa.unknown', 'openwa.unknown']);
  });

  it('lists the any-entry first, then each account by name or id', () => {
    const options = accountOptions([{ id: 'a', name: 'Sales', phone: '91', status: 'CONNECTED' }, { id: 'b', name: null, phone: null, status: 'DISCONNECTED' }], '*', 'Any', t);
    expect(options).toEqual([
      { value: '*', label: 'Any' },
      { value: 'a', label: 'openwa.accountOption {"name":"Sales","phone":"91","status":"CONNECTED"}' },
      { value: 'b', label: 'openwa.accountOption {"name":"b","phone":"","status":"DISCONNECTED"}' },
    ]);
  });
});

describe('the small helpers', () => {
  it('sends a picked moment as ISO, and nothing for none or a half-typed one', () => {
    expect(isoOf(SINCE)).toBe('2026-12-01T10:00:00.000Z');
    expect(isoOf(null)).toBeUndefined();
    expect(isoOf(new Date('nope'))).toBeUndefined();
  });

  it('lays out JSON to read and leaves anything else as it came', () => {
    expect(prettyJson('{"a":1}')).toBe('{\n  "a": 1\n}');
    expect(prettyJson('not json')).toBe('not json');
    expect(prettyJson(null)).toBe('');
  });

  it('wants Until after Since only when both are picked, and drops empty boxes', () => {
    expect(untilAfterSince({ since: null, until: UNTIL })).toBe(true);
    expect(untilAfterSince({ since: SINCE, until: null })).toBe(true);
    expect(untilAfterSince({ since: SINCE, until: UNTIL })).toBe(true);
    expect(untilAfterSince({ since: UNTIL, until: SINCE })).toBe(false);
    expect(orUndefined('  ')).toBeUndefined();
    expect(orUndefined(' x ')).toBe('x');
  });
});

describe('the chat history form', () => {
  const schema = makeChatHistorySchema(t);
  const valid = { ...CHAT_HISTORY_DEFAULTS, chat_id: '120363025555555555@g.us' };

  it('takes a chat, a mode and a limit within the server range', () => {
    expect(issues(schema.safeParse(valid))).toEqual([]);
    expect(issues(schema.safeParse({ ...valid, limit: '500' }))).toEqual([]);
  });

  it('refuses a missing or malformed chat, a limit out of range and Until before Since', () => {
    expect(issues(schema.safeParse({ ...valid, chat_id: '' }))).toContain('chat_id: openwa.form.chatIdRequired');
    expect(issues(schema.safeParse({ ...valid, chat_id: 'hello' }))).toEqual(['chat_id: openwa.form.chatIdInvalid']);
    for (const limit of ['0', '501', '2.5', '', 'ten']) expect(issues(schema.safeParse({ ...valid, limit }))).toEqual(['limit: openwa.form.limitRange {"min":1,"max":500}']);
    expect(issues(schema.safeParse({ ...valid, since: UNTIL, until: SINCE }))).toEqual(['until: openwa.form.untilBeforeSince']);
    expect(issues(schema.safeParse({ ...valid, since: new Date('nope') }))).toEqual(['since: openwa.form.badDate']);
  });

  it('asks only for what was chosen, letting the server pick the first connected account', () => {
    expect(toHistoryInput({ ...valid, account_id: FIRST_ACCOUNT })).toEqual({ account_id: undefined, chat_id: valid.chat_id, mode: 'AUTO', limit: 50, since: undefined, until: undefined });
    expect(toHistoryInput({ ...valid, account_id: 'acc-2', mode: 'LIVE', limit: '10', since: SINCE, until: UNTIL })).toEqual({
      account_id: 'acc-2', chat_id: valid.chat_id, mode: 'LIVE', limit: 10, since: SINCE.toISOString(), until: UNTIL.toISOString(),
    });
  });
});

describe('the table filters', () => {
  it('filters events by what was typed, every account by default', () => {
    const schema = makeEventsFilterSchema(t);
    expect(issues(schema.safeParse(EVENTS_FILTER_DEFAULTS))).toEqual([]);
    expect(issues(schema.safeParse({ ...EVENTS_FILTER_DEFAULTS, event: 'x'.repeat(201) }))).toEqual(['event: openwa.form.tooLong {"max":200}']);
    expect(toEventFilter(EVENTS_FILTER_DEFAULTS)).toEqual({ event: undefined, account_id: undefined, chat_id: undefined, message_id: undefined, since: undefined, until: undefined });
    expect(toEventFilter({ event: ' message.* ', account_id: 'acc-1', chat_id: 'c', message_id: 'm', since: SINCE, until: UNTIL })).toEqual({
      event: 'message.*', account_id: 'acc-1', chat_id: 'c', message_id: 'm', since: SINCE.toISOString(), until: UNTIL.toISOString(),
    });
  });

  it('filters the audit log, leaving "any" out', () => {
    const schema = makeAuditFilterSchema(t);
    expect(issues(schema.safeParse({ ...AUDIT_FILTER_DEFAULTS, since: UNTIL, until: SINCE }))).toEqual(['until: openwa.form.untilBeforeSince']);
    expect(toAuditFilter(AUDIT_FILTER_DEFAULTS)).toEqual({ op: undefined, account_id: undefined, chat_id: undefined, user_id: undefined, outcome: undefined, access: undefined, via: undefined, since: undefined, until: undefined });
    expect(toAuditFilter({ ...AUDIT_FILTER_DEFAULTS, op: 'Op', account_id: 'acc-1', chat_id: 'c', user_id: 'u', outcome: 'REFUSED', access: 'WRITE', via: 'MCP' })).toMatchObject({
      op: 'Op', account_id: 'acc-1', chat_id: 'c', user_id: 'u', outcome: 'REFUSED', access: 'WRITE', via: 'MCP',
    });
  });

  it('filters the coverage matrix, sending gaps only when asked', () => {
    const schema = makeCoverageFilterSchema(t);
    expect(issues(schema.safeParse(COVERAGE_FILTER_DEFAULTS))).toEqual([]);
    expect(toCoverageFilter(COVERAGE_FILTER_DEFAULTS)).toEqual({ status: undefined, access: undefined, area: undefined, search: undefined, gaps_only: undefined });
    expect(toCoverageFilter({ status: 'EXCLUDED', access: 'READ', area: 'chats', search: ' send ', gaps_only: true })).toEqual({ status: 'EXCLUDED', access: 'READ', area: 'chats', search: 'send', gaps_only: true });
  });
});

describe('running a capability', () => {
  it('prefills each required field with its example, default, first choice or an empty value', () => {
    const schema = {
      type: 'object',
      required: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k'],
      properties: {
        a: { type: 'string', examples: ['919811111111'] },
        b: { type: 'number', default: 20 },
        c: { enum: ['text', 'image'] },
        d: { type: 'object', required: ['x'], properties: { x: { type: 'boolean' } } },
        e: { type: 'array' },
        f: { type: 'integer' },
        g: { type: ['number', 'null'] },
        h: { type: 'string' },
        i: { type: 'null' },
        j: {},
        optional: { type: 'string' },
      },
    };
    expect(JSON.parse(exampleInput(JSON.stringify(schema)))).toEqual({ a: '919811111111', b: 20, c: 'text', d: { x: false }, e: [], f: 0, g: 0, h: '', i: '', j: '', k: '' });
  });

  it('starts from an empty object when there is no schema or it cannot be read', () => {
    expect(exampleInput(null)).toBe('{}');
    expect(exampleInput('{oops')).toBe('{}');
    expect(exampleInput(JSON.stringify({ type: 'object' }))).toBe('{}');
  });

  it('needs a capability, a JSON object, and a reason for a change', () => {
    const schema = makeRunCapabilitySchema(t, (op) => op === 'Send');
    const ok = { capability: 'Read', input_json: '{"a":1}', reason: '' };
    expect(issues(schema.safeParse(ok))).toEqual([]);
    expect(issues(schema.safeParse({ ...ok, input_json: '  ' }))).toEqual([]);
    expect(issues(schema.safeParse({ ...ok, capability: '' }))).toEqual(['capability: openwa.run.pickCapability']);
    for (const input_json of ['[1]', 'null', '"x"', '{bad']) expect(issues(schema.safeParse({ ...ok, input_json }))).toEqual(['input_json: openwa.run.badJson']);
    expect(issues(schema.safeParse({ ...ok, input_json: `{"a":"${'x'.repeat(INPUT_MAX)}"}` }))).toContain('input_json: openwa.form.tooLong {"max":20000}');
    expect(issues(schema.safeParse({ ...ok, capability: 'Send', reason: '  ' }))).toEqual(['reason: openwa.run.reasonRequired']);
    expect(issues(schema.safeParse({ ...ok, capability: 'Send', reason: 'Follow-up' }))).toEqual([]);
    expect(issues(schema.safeParse({ ...ok, reason: 'x'.repeat(REASON_MAX + 1) }))).toEqual(['reason: openwa.form.tooLong {"max":500}']);
  });
});
