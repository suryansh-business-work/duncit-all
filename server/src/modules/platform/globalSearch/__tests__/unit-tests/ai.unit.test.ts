import { effectiveRoleKeys } from '@modules/access/user/effective-roles';
import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { logs } from '@observability/log';
import { openaiChat } from '@services/openai/openai.client';
import type { AuthUser } from '@context';
import type { UserCaller } from '@utils/execute-as-user';
import { AI_MAX_QUESTION_CHARS, AI_MAX_SEARCHES, AI_PLAN_TASK, AI_SUMMARY_TASK } from '../../globalSearch.constants';
import { askGlobalSearchAi, catalogueLines, cleanQuestion, mergeGroups, parsePlan, writeSummary } from '../../globalSearch.ai';
import { providersFor, searchEverywhere, type SearchGroup } from '../../globalSearch.service';
import type { SearchProvider } from '../../globalSearch.types';

jest.mock('@modules/access/user/effective-roles', () => ({ effectiveRoleKeys: jest.fn() }));
jest.mock('@modules/ai/prompt/prompt.service', () => ({ resolvePrompt: jest.fn() }));
jest.mock('@services/openai/openai.client', () => ({ openaiChat: jest.fn() }));
jest.mock('../../globalSearch.service', () => ({ providersFor: jest.fn(), searchEverywhere: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));

const chat = openaiChat as jest.Mock;
const prompt = resolvePrompt as jest.Mock;
const providers = providersFor as jest.Mock;
const search = searchEverywhere as jest.Mock;
const user = { id: 'u1' } as AuthUser;
const caller = {} as UserCaller;

const provider = (key: string, keywords?: string[]): SearchProvider => ({
  key,
  portal: 'crm',
  entityKey: key.split('.')[1] as string,
  entityLabel: `Label ${key}`,
  table: `${key}Table`,
  select: 'id',
  keywords,
  title: () => 'x',
  path: () => '/x',
});

const group = (providerKey: string, ids: string[], total = ids.length): SearchGroup => ({
  provider: providerKey,
  portal: 'crm',
  portal_name: 'CRM',
  entity_key: providerKey.split('.')[1] as string,
  entity_label: `Label ${providerKey}`,
  total,
  hits: ids.map((id) => ({ id, provider: providerKey, portal: 'crm', title: `Title ${id}`, subtitle: id === '1' ? 'Sub' : null, path: `/x/${id}`, url: `/x/${id}` })),
});

describe('cleanQuestion', () => {
  it('folds whitespace and trims', () => {
    expect(cleanQuestion('  venue   leads \n in Lucknow ')).toBe('venue leads in Lucknow');
  });

  it('refuses a question that is empty, missing, one character or over the limit', () => {
    expect(() => cleanQuestion('')).toThrow('Ask a question');
    expect(() => cleanQuestion(null)).toThrow('Ask a question');
    expect(() => cleanQuestion(undefined)).toThrow('Ask a question');
    expect(() => cleanQuestion('a')).toThrow('Ask a question');
    expect(() => cleanQuestion('x'.repeat(AI_MAX_QUESTION_CHARS + 1))).toThrow('Keep the question under');
    expect(cleanQuestion('x'.repeat(AI_MAX_QUESTION_CHARS))).toHaveLength(AI_MAX_QUESTION_CHARS);
  });
});

describe('catalogueLines', () => {
  it('lists key, console name, label and keywords, falling back to the console key for an unknown console', () => {
    const lines = catalogueLines([provider('crm.lead', ['lead', 'prospect']), { ...provider('zzz.thing'), portal: 'zzz' }]).split('\n');
    expect(lines[0]).toBe('crm.lead | CRM | Label crm.lead | lead, prospect');
    expect(lines[1]).toBe('zzz.thing | zzz | Label zzz.thing | ');
  });
});

describe('parsePlan', () => {
  const allowed = new Set(['crm.lead', 'crm.call']);

  it('keeps searches with cleaned text and only the providers this person may search', () => {
    const content = JSON.stringify({ searches: [{ text: '  asha  sharma ', providers: ['crm.lead', 'finance.invoice', 7, 'crm.lead'] }] });
    expect(parsePlan(content, allowed)).toEqual([{ text: 'asha sharma', providers: ['crm.lead'] }]);
  });

  it('drops entries without text, with unusable text, or repeating an earlier text in another case', () => {
    const content = JSON.stringify({
      searches: [null, { text: 5 }, { text: 'a' }, { text: 'Asha' }, { text: 'asha' }, { text: 'priya', providers: 'crm.lead' }],
    });
    expect(parsePlan(content, allowed)).toEqual([
      { text: 'Asha', providers: [] },
      { text: 'priya', providers: [] },
    ]);
  });

  it('keeps at most the allowed number of searches and eight providers each', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ text: `term ${i}` }));
    expect(parsePlan(JSON.stringify({ searches: many }), allowed)).toHaveLength(AI_MAX_SEARCHES);
    const wide = new Set(Array.from({ length: 20 }, (_, i) => `p.k${i}`));
    const plan = parsePlan(JSON.stringify({ searches: [{ text: 'ab', providers: [...wide] }] }), wide);
    expect(plan[0]?.providers).toHaveLength(8);
  });

  it('treats a missing or non-list searches field as an empty plan', () => {
    expect(parsePlan('{}', allowed)).toEqual([]);
    expect(parsePlan('{"searches":"x"}', allowed)).toEqual([]);
    expect(parsePlan('', allowed)).toEqual([]);
  });

  it('rejects content that is not a JSON object', () => {
    expect(() => parsePlan('not json', allowed)).toThrow();
    expect(() => parsePlan('[1]', allowed)).toThrow();
    expect(() => parsePlan('null', allowed)).toThrow();
  });
});

describe('mergeGroups', () => {
  it('lists a record found by two searches once, keeps the larger total, and cuts to the group size', () => {
    const merged = mergeGroups([[group('crm.lead', ['1', '2'], 5)], [group('crm.lead', ['2', '3', '4'], 9), group('crm.call', ['9'])]], 3);
    expect(merged.map((g) => g.provider)).toEqual(['crm.lead', 'crm.call']);
    expect(merged[0]?.hits.map((h) => h.id)).toEqual(['1', '2', '3']);
    expect(merged[0]?.total).toBe(9);
  });

  it('does not change the groups it was given', () => {
    const first = group('crm.lead', ['1']);
    mergeGroups([[first], [group('crm.lead', ['2'])]], 5);
    expect(first.hits.map((h) => h.id)).toEqual(['1']);
  });
});

describe('writeSummary', () => {
  beforeEach(() => prompt.mockResolvedValue({ model: 'm', content: 'PROMPT' }));

  it('is null without asking the model when nothing was found', async () => {
    expect(await writeSummary('q', [])).toBeNull();
    expect(chat).not.toHaveBeenCalled();
  });

  it('sends the counts and the first results as data to the summary task and returns the trimmed text', async () => {
    chat.mockResolvedValue({ ok: true, content: JSON.stringify({ summary: '  Found 2 leads.  ' }) });
    expect(await writeSummary('leads?', [group('crm.lead', ['1', '2'], 7)])).toBe('Found 2 leads.');
    const [vars] = [prompt.mock.calls[0][1]];
    expect(vars.question).toBe('leads?');
    expect(vars.results).toContain('Label crm.lead (CRM): 7 found');
    expect(vars.results).toContain('- Label crm.lead: Title 1 — Sub');
    expect(vars.results).toContain('- Label crm.lead: Title 2');
    expect(chat).toHaveBeenCalledWith(expect.objectContaining({ task: AI_SUMMARY_TASK, json: true }));
  });

  it('limits the written answer to 600 characters', async () => {
    chat.mockResolvedValue({ ok: true, content: JSON.stringify({ summary: 'x'.repeat(900) }) });
    expect(await writeSummary('q', [group('crm.lead', ['1'])])).toHaveLength(600);
  });

  it('is null, with a warning, when the model is off or over its limit', async () => {
    chat.mockResolvedValue({ ok: false, code: 'AI_LIMIT' });
    expect(await writeSummary('q', [group('crm.lead', ['1'])])).toBeNull();
    expect(logs.server.warn).toHaveBeenCalledWith('globalSearch', 'summaryUnavailable', { code: 'AI_LIMIT' });
  });

  it('is null, with a warning, when the answer is not usable JSON, not a string or blank', async () => {
    for (const content of ['nope', JSON.stringify({ summary: 4 }), JSON.stringify({ summary: '   ' })]) {
      chat.mockResolvedValue({ ok: true, content });
      expect(await writeSummary('q', [group('crm.lead', ['1'])])).toBeNull();
    }
    expect(logs.server.warn).toHaveBeenCalledWith('globalSearch', 'summaryInvalid', {});
  });
});

describe('askGlobalSearchAi', () => {
  const base = { caller, user, question: 'venue leads in Lucknow', perGroup: 5 };
  const round = (groups: SearchGroup[], extra = {}) => ({ text: 't', groups, searched: 4, skipped: 1, failed: 0, ...extra });

  beforeEach(() => {
    (effectiveRoleKeys as jest.Mock).mockResolvedValue(['R']);
    providers.mockReturnValue([provider('crm.lead'), provider('crm.call')]);
    prompt.mockResolvedValue({ model: 'm', content: 'PROMPT' });
  });

  it('refuses a bad question before reading roles or calling the model', async () => {
    await expect(askGlobalSearchAi({ ...base, question: 'a' })).rejects.toThrow('Ask a question');
    expect(chat).not.toHaveBeenCalled();
  });

  it('answers empty without calling the model when the person can search nothing', async () => {
    providers.mockReturnValue([]);
    expect(await askGlobalSearchAi(base)).toEqual({ question: base.question, interpreted: [], summary: null, groups: [], searched: 0, skipped: 0, failed: 0 });
    expect(chat).not.toHaveBeenCalled();
  });

  it('throws the shared AI error when the planner is unavailable', async () => {
    chat.mockResolvedValue({ ok: false, code: 'AI_DISABLED', message: 'off' });
    await expect(askGlobalSearchAi(base)).rejects.toThrow();
    expect(search).not.toHaveBeenCalled();
  });

  it('answers empty when the plan has no usable search', async () => {
    chat.mockResolvedValue({ ok: true, content: JSON.stringify({ searches: [] }) });
    expect(await askGlobalSearchAi(base)).toMatchObject({ interpreted: [], groups: [], searched: 2 });
    expect(search).not.toHaveBeenCalled();
  });

  it('plans, runs each planned search as the person in turn, merges and summarises', async () => {
    chat
      .mockResolvedValueOnce({ ok: true, content: JSON.stringify({ searches: [{ text: 'lucknow', providers: ['crm.lead', 'other.kind'] }, { text: 'venue' }] }) })
      .mockResolvedValueOnce({ ok: true, content: JSON.stringify({ summary: 'Two leads.' }) });
    search
      .mockResolvedValueOnce(round([group('crm.lead', ['1'])], { searched: 3, skipped: 2, failed: 1 }))
      .mockResolvedValueOnce(round([group('crm.lead', ['1', '2'])]));
    const out = await askGlobalSearchAi(base);
    expect(chat.mock.calls[0][0]).toMatchObject({ task: AI_PLAN_TASK, temperature: 0 });
    expect(chat.mock.calls[0][0].messages[1]).toEqual({ role: 'user', content: base.question });
    expect(search.mock.calls[0][0]).toMatchObject({ caller, user, text: 'lucknow', perGroup: 5, providers: ['crm.lead'] });
    expect(search.mock.calls[1][0]).toMatchObject({ text: 'venue', providers: [] });
    expect(out).toMatchObject({ question: base.question, interpreted: ['lucknow', 'venue'], summary: 'Two leads.', searched: 4, skipped: 2, failed: 1 });
    expect(out.groups).toHaveLength(1);
    expect(out.groups[0]?.hits.map((h) => h.id)).toEqual(['1', '2']);
  });
});
