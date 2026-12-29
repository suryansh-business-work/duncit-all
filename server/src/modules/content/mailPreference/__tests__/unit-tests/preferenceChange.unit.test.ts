/** What a preference change is recorded as: the ref a link carries, and the fields an event row keeps. */
import { Kind, parse } from 'graphql';
import { NO_PROOF, OPT_OUT_REASONS, changeFields, cleanPreferenceRef, parsePreferenceRef } from '../../preferenceChange';
import { mailPreferenceTypeDefs } from '../../mailPreference.schema';

const LONGEST = 'x'.repeat(80);

describe('cleanPreferenceRef', () => {
  it.each([
    ['campaign:diwali-2026', 'campaign:diwali-2026'],
    ['template:welcome', 'template:welcome'],
    ['template:pod.reminder_v2', 'template:pod.reminder_v2'],
    ['  campaign:abc  ', 'campaign:abc'],
    [`campaign:${LONGEST}`, `campaign:${LONGEST}`],
  ])('keeps %s', (raw, kept) => {
    expect(cleanPreferenceRef(raw)).toBe(kept);
  });

  it.each([
    ['nothing', undefined],
    ['null', null],
    ['an empty string', ''],
    ['only spaces', '   '],
    ['a kind with no id', 'campaign:'],
    ['an id with no kind', ':welcome'],
    ['a kind that is not ours', 'newsletter:abc'],
    ['a kind in the wrong case', 'Campaign:abc'],
    ['a space inside the id', 'campaign:a b'],
    ['markup', 'campaign:<script>'],
    ['a second part', 'campaign:abc:def'],
    ['a second line', 'campaign:abc\ntemplate:welcome'],
    ['an id one character too long', `campaign:${LONGEST}x`],
  ])('drops %s instead of refusing the link', (_name, raw) => {
    expect(cleanPreferenceRef(raw)).toBe('');
  });
});

describe('the reasons the API accepts', () => {
  it('are exactly the ones the rows can store', () => {
    const definition = parse(mailPreferenceTypeDefs).definitions.find(
      (node) => node.kind === Kind.ENUM_TYPE_DEFINITION && node.name.value === 'PreferenceOptOutReason'
    );
    const values = definition?.kind === Kind.ENUM_TYPE_DEFINITION ? definition.values?.map((value) => value.name.value) : [];
    expect(values).toEqual([...OPT_OUT_REASONS]);
  });
});

describe('parsePreferenceRef', () => {
  it('splits a ref into what it was and which one', () => {
    expect(parsePreferenceRef('campaign:diwali')).toEqual({ kind: 'campaign', id: 'diwali' });
    expect(parsePreferenceRef('template:pod.reminder')).toEqual({ kind: 'template', id: 'pod.reminder' });
  });

  it.each([undefined, null, '', 'campaign:', 'newsletter:abc'])('answers null for %s', (ref) => {
    expect(parsePreferenceRef(ref)).toBeNull();
  });
});

describe('changeFields', () => {
  it('keeps the trigger and a good ref', () => {
    expect(changeFields({ trigger: 'UNSUBSCRIBE_LINK', ref: ' template:welcome ', confirm: true })).toEqual({
      trigger: 'UNSUBSCRIBE_LINK',
      ref: 'template:welcome',
      ...NO_PROOF,
    });
  });

  it('records an unknown change as empty, and drops a mangled ref without losing the trigger', () => {
    expect(changeFields({})).toEqual({ trigger: '', ref: '', ...NO_PROOF });
    expect(changeFields({ trigger: 'SETTINGS', ref: 'javascript:alert(1)' })).toEqual({ trigger: 'SETTINGS', ref: '', ...NO_PROOF });
  });

  it('keeps the proof of an answer the team recorded', () => {
    const record = { proof_source: 'EVENT' as const, proof: 'Signed the sheet at the desk', recorded_by: 'u1' };
    expect(changeFields({ trigger: 'TEAM_RECORDED', record })).toEqual({ trigger: 'TEAM_RECORDED', ref: '', ...record });
  });
});
