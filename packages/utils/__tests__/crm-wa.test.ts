import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  describeWaRule,
  emptyWaFilter,
  fromWaFilter,
  isWaRuleComplete,
  newWaRule,
  toWaFilterInput,
  WA_FILTER_FIELDS,
  WA_LOG_SOURCES,
  WA_MEDIA_ACCEPT,
  WA_MEDIA_RULES,
  waBroadcastStatusView,
  waFileProblem,
  waGroupLabel,
  waFilterField,
  waFilterOp,
  waFilterOps,
  waHealthView,
  waInitials,
  waKindKey,
  waKindOfFile,
  waLogActionKey,
  waLogActionRuns,
  waLogLevelView,
  waLogSourceKey,
  waMessageStatusView,
  waNumberStatusView,
  waPercent,
  waPersonName,
  waPhoneLabel,
  waReasonKey,
  waRecipientStatusView,
  waRuleCount,
  rowRangeCount,
  waSelection,
  waStageView,
} from '../src';

const server = (file: string): string => readFileSync(join(__dirname, '../../../server/src/modules/crm/whatsapp', file), 'utf8');

describe('WhatsApp codes', () => {
  it('gives every code its words and tone, and an unknown one the same neutral words', () => {
    expect(waStageView('INTERESTED')).toEqual({ labelKey: 'crmWa.stage.interested', tone: 'success' });
    expect(waNumberStatusView('NOT_ON_WHATSAPP').tone).toBe('error');
    expect(waMessageStatusView('READ').labelKey).toBe('crmWa.message.read');
    expect(waBroadcastStatusView('PAUSED').tone).toBe('warning');
    expect(waRecipientStatusView('SKIPPED').labelKey).toBe('crmWa.recipient.skipped');
    expect(waLogLevelView('ERROR').tone).toBe('error');
    expect(waHealthView('STOP').tone).toBe('error');
    for (const unknown of ['SOMETHING', '', null, undefined, 'constructor']) {
      expect(waStageView(unknown)).toEqual({ labelKey: 'crmWa.common.unknown', tone: 'default' });
    }
  });

  it('has a sentence for every limit, skip and warning the server answers', () => {
    const codes = [...server('whatsapp.safety.ts').matchAll(/\['([A-Z_]+)', (?!')/g), ...server('whatsapp.broadcast.ts').matchAll(/\['([A-Z_]+)', (?!')/g)].map((m) => m[1]);
    const skips = [...server('whatsapp.broadcast.ts').matchAll(/return '([A-Z_]+)'|reason: '([A-Z_]+)'/g)].map((m) => m[1] ?? m[2]);
    expect(codes.length).toBeGreaterThan(10);
    for (const code of [...codes, ...skips]) expect([code, waReasonKey(code)]).toEqual([code, expect.stringMatching(/^crmWa\.reason\./)]);
    expect(waReasonKey('A sentence the gateway sent')).toBeNull();
    expect(waReasonKey(null)).toBeNull();
  });

  it('names log sources and actions, and runs only the ones a button can carry out', () => {
    for (const source of WA_LOG_SOURCES) expect(waLogSourceKey(source)).toMatch(/^crmWa\.log\.source/);
    expect(waLogSourceKey('other')).toBe('crmWa.common.unknown');
    expect(waLogActionKey('RELINK')).toBe('crmWa.log.actionRelink');
    expect(waLogActionKey('???')).toBe('crmWa.log.actionNone');
    expect(['RECONNECT', 'PAUSE_SENDING', 'WAIT', 'NONE'].map(waLogActionRuns)).toEqual([true, true, false, false]);
  });
});

describe('WhatsApp people and files', () => {
  it('shows the best name, or the number, or that it is hidden', () => {
    expect(waPersonName({ display_name: 'Asha', phone: '91' }, 'hidden')).toBe('Asha');
    expect(waPersonName({ name: '', push_name: 'ash', phone: '91' }, 'hidden')).toBe('ash');
    expect(waPersonName({ phone: '9198' }, 'hidden')).toBe('+9198');
    expect(waPhoneLabel('', 'hidden')).toBe('hidden');
    expect(waInitials('Asha  Rao Iyer')).toBe('AR');
    expect(waInitials('+9198')).toBe('9');
    expect(waInitials('')).toBe('');
  });

  it('names a group together with its community, when it has one', () => {
    const t = (key: string, options?: { vars?: Record<string, string | number> }) => `${key}|${String(options?.vars?.group)}|${String(options?.vars?.community)}`;
    expect(waGroupLabel({ jid: 'g1', name: 'Runners', community_name: 'Duncit Lucknow' }, t)).toBe('crmWa.common.groupInCommunity|Runners|Duncit Lucknow');
    expect(waGroupLabel({ jid: 'g1', name: '', community_name: 'Duncit Lucknow' }, t)).toBe('crmWa.common.groupInCommunity|g1|Duncit Lucknow');
    expect(waGroupLabel({ jid: 'g1', name: 'Runners', community_name: null }, t)).toBe('Runners');
    expect(waGroupLabel({ jid: 'g1', name: '' }, t)).toBe('g1');
  });

  it('takes only what WhatsApp takes', () => {
    expect(waKindOfFile('image/png')).toBe('IMAGE');
    expect(waKindOfFile('application/pdf')).toBe('DOCUMENT');
    expect(waKindOfFile('application/x-msdownload')).toBeNull();
    expect(waFileProblem({ type: 'video/mp4', size: 1 })).toBeNull();
    expect(waFileProblem({ type: 'video/mp4', size: WA_MEDIA_RULES.VIDEO.maxBytes + 1 })).toBe('crmWa.compose.fileSize');
    expect(waFileProblem({ type: 'image/svg+xml', size: 1 })).toBe('crmWa.compose.fileType');
    expect(WA_MEDIA_ACCEPT.split(',')).toContain('audio/ogg');
    expect(waKindKey('VIDEO')).toBe('crmWa.kind.video');
    expect(waKindKey('POLL')).toBe('crmWa.kind.other');
  });

  it('covers a range of rows of the view before ticks or everything', () => {
    const query = { search: 'x', sort_by: 'name' };
    expect(waSelection(['a'], true, query, { from: 5, to: 9 })).toEqual({ query, row_from: 5, row_to: 9 });
    expect(waSelection(['a'], false, query, null)).toEqual({ ids: ['a'] });
    expect([rowRangeCount({ from: 5, to: 9 }), rowRangeCount({ from: 3, to: 3 })]).toEqual([5, 1]);
  });

  it('covers the ticked rows, or everything the view matches', () => {
    expect(waSelection(['a'], false, { search: 'x' })).toEqual({ ids: ['a'] });
    expect(waSelection(['a'], true, { search: 'x' })).toEqual({ all_matching: true, query: { search: 'x' } });
    expect([waPercent(1, 3), waPercent(1, 0)]).toEqual([33, 0]);
  });
});

describe('advanced filter', () => {
  it('offers exactly the fields the server lets a filter name, of the same kind', () => {
    const block = server('whatsapp.filters.ts').split('LEAD_FILTER_FIELDS')[1].split('};')[0];
    const kinds: Record<string, string> = { text: 'text', num: 'number', date: 'date', bool: 'boolean', list: 'list' };
    const allowed = Object.fromEntries([...block.matchAll(/^ {2}(\w+): (text|num|date|bool|list)\(/gm)].map((m) => [m[1], kinds[m[2]]]));
    expect(Object.keys(allowed).length).toBeGreaterThan(30);
    expect(Object.fromEntries(WA_FILTER_FIELDS.map((f) => [f.key, f.kind]))).toEqual(allowed);
  });

  it('starts a rule with the first operator of its field', () => {
    expect(newWaRule('has_replied')).toEqual({ field: 'has_replied', op: 'is_true', value: null, values: null });
    expect(newWaRule('imported_at').op).toBe('last_days');
    expect(newWaRule('nope').field).toBe(WA_FILTER_FIELDS[0].key);
    expect(newWaRule()).toEqual({ field: 'city', op: 'in', value: null, values: null });
    for (const field of WA_FILTER_FIELDS) expect(newWaRule(field.key).op).toBe(waFilterOps(field.kind)[0].op);
    expect(waFilterOps('number').map((o) => o.op)).toEqual(['gte', 'lte', 'eq', 'between']);
    expect(waFilterOp('text', 'ne')?.labelKey).toBe('crmWa.op.notEquals');
    expect(waFilterOp('text', 'zzz')).toBeUndefined();
  });

  it('knows when a rule is finished', () => {
    const done = (field: string, op: string, value?: string | null, values?: string[]) => isWaRuleComplete({ field, op, value, values });
    expect(done('city', 'in', null, ['', 'Lucknow'])).toBe(true);
    expect(done('city', 'in', null, [' '])).toBe(false);
    expect(done('city', 'in')).toBe(false);
    expect(done('messages_sent', 'between')).toBe(false);
    expect(done('city', 'contains')).toBe(false);
    expect(done('city', 'contains', ' ')).toBe(false);
    expect(done('city', 'contains', 'luck')).toBe(true);
    expect(done('city', 'is_empty')).toBe(true);
    expect(done('messages_sent', 'between', null, ['1'])).toBe(false);
    expect(done('messages_sent', 'between', null, ['1', '2'])).toBe(true);
    expect(done('imported_at', 'last_days', '0')).toBe(false);
    expect(done('imported_at', 'last_days', '7')).toBe(true);
    expect(done('nope', 'eq', 'x')).toBe(false);
    expect(done('city', 'zzz', 'x')).toBe(false);
  });

  it('sends only finished rules, trimmed, and nothing at all when none is finished', () => {
    const filter = {
      match: 'ANY' as const,
      rules: [{ field: 'city', op: 'contains', value: ' Luck ' }, newWaRule('name')],
      groups: [
        { match: 'ALL' as const, rules: [{ field: 'tags', op: 'in', values: [' yoga ', ''] }] },
        { match: 'ALL' as const, rules: [newWaRule('city')] },
      ],
    };
    expect(toWaFilterInput(filter)).toEqual({
      match: 'ANY',
      rules: [{ field: 'city', op: 'contains', value: 'Luck', values: [] }],
      groups: [{ match: 'ALL', rules: [{ field: 'tags', op: 'in', value: null, values: ['yoga'] }] }],
    });
    expect(waRuleCount(filter)).toBe(2);
    expect(toWaFilterInput(emptyWaFilter())).toBeNull();
    expect(toWaFilterInput(null)).toBeNull();
    expect(waRuleCount(undefined)).toBe(0);
  });

  it('reads a saved or AI filter, dropping fields it does not know', () => {
    expect(fromWaFilter({ match: 'WHATEVER', rules: [{ field: 'city', op: 'in', values: ['A'] }, { field: 'salary', op: 'gte', value: '1' }], groups: [{ rules: null }] })).toEqual({
      match: 'ALL',
      rules: [{ field: 'city', op: 'in', value: null, values: ['A'] }],
      groups: [{ match: 'ALL', rules: [] }],
    });
    expect(fromWaFilter(null)).toEqual(emptyWaFilter());
    expect(fromWaFilter({ match: 'ANY', rules: [{ field: 'city', op: 'contains', value: 'Luck' }] })).toEqual({
      match: 'ANY',
      rules: [{ field: 'city', op: 'contains', value: 'Luck', values: null }],
      groups: [],
    });
  });

  it('says a rule in words', () => {
    const t = (key: string) => key.split('.').at(-1) ?? key;
    expect(describeWaRule({ field: 'city', op: 'in', values: ['Lucknow', 'Kanpur'] }, t)).toBe('city in Lucknow, Kanpur');
    expect(describeWaRule({ field: 'stage', op: 'in', values: ['NEW'] }, t)).toBe('stage in new');
    expect(describeWaRule({ field: 'has_replied', op: 'is_true' }, t)).toBe('hasReplied yes');
    expect(describeWaRule({ field: 'messages_sent', op: 'zzz', value: '3' }, t)).toBe('messagesSent zzz 3');
    expect(describeWaRule({ field: 'gone', op: 'eq', value: 'x' }, t)).toBe('gone');
    expect(waFilterField('gone')).toBeUndefined();
  });
});
