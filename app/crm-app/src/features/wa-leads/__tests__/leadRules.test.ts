import { isOptedOut, leadTags, toEditInput, toEditValues, type LeadDetail } from '../leadRules';
import { filterText, groupText, ruleText } from '../ruleText';
import { fallbackT } from '@/i18n/fallback';

/** The rules of one lead: opting out, its tags, and what a save sends. */

const lead = (o: Record<string, unknown> = {}) =>
  ({
    name: 'Asha',
    city: null,
    stage: 'SOMETHING',
    tags: ['VIP'],
    list_ids: ['l1', 'gone'],
    notes: null,
    do_not_campaign: false,
    do_not_campaign_reason: null,
    ...o,
  }) as unknown as LeadDetail;

describe('isOptedOut', () => {
  it('holds until the person writes again', () => {
    expect(isOptedOut({ opted_out_at: null })).toBe(false);
    expect(isOptedOut({ opted_out_at: '2026-11-20T10:00:00Z' })).toBe(true);
    expect(
      isOptedOut({
        opted_out_at: '2026-11-20T10:00:00Z',
        last_received_at: '2026-11-20T10:00:00Z',
      }),
    ).toBe(true);
    expect(
      isOptedOut({
        opted_out_at: '2026-11-20T10:00:00Z',
        last_received_at: '2026-11-21T10:00:00Z',
      }),
    ).toBe(false);
  });
});

describe('leadTags', () => {
  it('shows a person’s tags first, and AI’s only when no one set them by hand', () => {
    expect(leadTags({ tags: ['VIP'], ai_tags: ['vip', 'runner'] })).toEqual([
      { key: 'own-VIP', label: 'VIP', ai: false },
      { key: 'ai-runner', label: 'runner', ai: true },
    ]);
  });
});

describe('the edit form', () => {
  it('fills empty fields and falls back to New for a stage it does not know', () => {
    expect(toEditValues(lead())).toMatchObject({ city: '', stage: 'NEW', notes: '' });
    expect(toEditValues(lead({ stage: 'REPLIED' })).stage).toBe('REPLIED');
  });

  it('sends the campaign flag only when it changed, because saving records who set it', () => {
    const same = toEditValues(lead());
    expect(toEditInput(same, lead(), ['l1'])).not.toHaveProperty('do_not_campaign');
    expect(toEditInput({ ...same, do_not_campaign: true }, lead(), ['l1'])).toMatchObject({
      do_not_campaign: true,
      do_not_campaign_reason: '',
    });
    const out = lead({ do_not_campaign: true, do_not_campaign_reason: 'Asked' });
    expect(
      toEditInput({ ...toEditValues(out), do_not_campaign_reason: 'Complained' }, out, ['l1']),
    ).toMatchObject({ do_not_campaign: true, do_not_campaign_reason: 'Complained' });
  });

  it('never empties the lists when they could not be read', () => {
    const values = toEditValues(lead());
    expect(toEditInput(values, lead(), null)).not.toHaveProperty('list_ids');
    expect(toEditInput(values, lead(), ['l1'])).toMatchObject({ list_ids: ['l1'] });
  });
});

describe('a filter in words', () => {
  const facets = {
    groups: [{ value: 'g1', label: 'Runners', count: 3 }],
  } as never;

  it('names a group by its name, a code by its words and a day by its date', () => {
    expect(
      ruleText({ field: 'source_group_jids', op: 'in', values: ['g1', 'g9'] }, fallbackT, facets),
    ).toBe('Group is any of Runners, g9');
    expect(ruleText({ field: 'stage', op: 'in', values: ['REPLIED'] }, fallbackT, null)).toBe(
      'Stage is any of Replied',
    );
    expect(ruleText({ field: 'imported_at', op: 'last_days', value: '7' }, fallbackT, null)).toBe(
      'Added on is in the last (days) 7',
    );
    expect(
      ruleText({ field: 'imported_at', op: 'gte', value: '2026-11-20T00:00:00Z' }, fallbackT, null),
    ).not.toContain('T00:00');
    expect(ruleText({ field: 'imported_at', op: 'gte', value: 'soon' }, fallbackT, null)).toBe(
      'Added on is on or after soon',
    );
    expect(ruleText({ field: 'unknown', op: 'in' }, fallbackT, null)).toBe('unknown');
  });

  it('joins rules and groups', () => {
    const rule = { field: 'has_replied', op: 'is_true' };
    const other = { field: 'is_business', op: 'is_false' };
    expect(groupText({ match: 'ANY', rules: [rule, other] }, fallbackT, null)).toBe(
      'Any of: Has replied is yes / Business account is no',
    );
    expect(groupText({ match: 'ALL', rules: [rule] }, fallbackT, null)).toBe(
      'All of: Has replied is yes',
    );
    expect(filterText({ match: 'ALL', rules: [rule], groups: [] }, fallbackT, null)).toBe(
      'Has replied is yes',
    );
    expect(
      filterText(
        { match: 'ANY', rules: [rule], groups: [{ match: 'ALL', rules: [other] }] },
        fallbackT,
        null,
      ),
    ).toBe('Match any: Has replied is yes / All of: Business account is no');
    expect(filterText({ match: 'ALL', rules: [rule, other], groups: [] }, fallbackT, null)).toBe(
      'Match all: Has replied is yes / Business account is no',
    );
  });
});
