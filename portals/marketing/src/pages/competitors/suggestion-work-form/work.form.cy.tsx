import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useTranslation } from '@duncit/app-settings';
import { toWorkInput, toWorkValues, workSchema } from './work.form';
import type { Suggestion } from '../types';

const translator = () => renderHook(() => useTranslation()).result.current.t;

const suggestion: Suggestion = {
  id: 's1',
  business_id: 'b1',
  business_name: 'Pods',
  title: 'Post a recap reel after every pod',
  detail: '',
  why: '',
  area: 'CONTENT',
  impact: 'HIGH',
  effort: 'LOW',
  status: 'PLANNED',
  origin: 'FOUND',
  competitor_names: [],
  evidence: [],
  assignee_id: 'u1',
  assignee_name: 'Asha',
  due_at: '2026-12-10T00:00:00.000Z',
  note: 'Start in Lucknow',
  times_suggested: 2,
  created_at: null,
};

describe('suggestion work form', () => {
  it('starts from what is saved, with nobody and no date as empty', () => {
    expect(toWorkValues(suggestion)).toEqual({ status: 'PLANNED', impact: 'HIGH', effort: 'LOW', assignee_id: 'u1', due_at: '2026-12-10T00:00:00.000Z', note: 'Start in Lucknow' });
    expect(toWorkValues({ ...suggestion, assignee_id: null, due_at: null })).toMatchObject({ assignee_id: '', due_at: '' });
  });

  it('sends nobody and no date as null, which clears them', () => {
    expect(toWorkInput({ ...toWorkValues(suggestion), assignee_id: '', due_at: '' })).toMatchObject({ assignee_id: null, due_at: null });
    expect(toWorkInput(toWorkValues(suggestion))).toMatchObject({ assignee_id: 'u1', due_at: '2026-12-10T00:00:00.000Z' });
  });

  it('refuses a status it does not know and a note over 2000 characters', () => {
    const schema = workSchema(translator());
    expect(schema.safeParse(toWorkValues(suggestion)).success).toBe(true);
    expect(schema.safeParse({ ...toWorkValues(suggestion), status: 'MAYBE' }).success).toBe(false);
    const long = schema.safeParse({ ...toWorkValues(suggestion), note: 'x'.repeat(2001) });
    expect(long.success ? [] : long.error.issues.map(({ message }) => message)).toEqual(['Keep it under 2000 characters.']);
  });
});
