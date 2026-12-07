// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CrmSurveyAnswers } from '@duncit/utils';
import { useSurveySections } from '../src/react/useSurveySections';
import { copy, SURVEY } from './fixtures';

const FIRST_DONE: CrmSurveyAnswers = { q1: { value: 'Yes', values: [] }, q2: { value: '', values: ['Sat'] } };

function sections(answers: CrmSurveyAnswers = {}, onBack: (() => void) | null = vi.fn()) {
  const onContinue = vi.fn();
  const hook = renderHook(({ a }) => useSurveySections(SURVEY, a, copy, onContinue, onBack), { initialProps: { a: answers } });
  return { onContinue, onBack, hook };
}

describe('useSurveySections', () => {
  it('opens on the first section, and Back there leaves the survey', () => {
    const onBack = vi.fn();
    const { result } = sections({}, onBack).hook;
    expect(result.current.index).toBe(0);
    expect(result.current.section.title).toBe('Your experience');
    expect(result.current.back).toBe(onBack);
  });

  it('has no way back from the first section when the survey is the first step', () => {
    expect(sections({}, null).hook.result.current.back).toBeNull();
  });

  it('stops on the first required blank and names it', () => {
    const { onContinue, hook } = sections();
    act(() => hook.result.current.next());
    expect(hook.result.current).toMatchObject({ index: 0, missing: 'q1', blankLabel: 'Have you hosted before?' });
    expect(onContinue).not.toHaveBeenCalled();
  });

  it('clears the flag once that question is answered, and keeps it for another', () => {
    const { result } = sections().hook;
    act(() => result.current.next());
    act(() => result.current.answered('q2'));
    expect(result.current.missing).toBe('q1');
    act(() => result.current.answered('q1'));
    expect(result.current).toMatchObject({ missing: null, blankLabel: undefined });
  });

  it('moves section by section, Back returns to the one before, and the last hands on', () => {
    const { onContinue, hook } = sections(FIRST_DONE);
    act(() => hook.result.current.next());
    expect(hook.result.current).toMatchObject({ index: 1, missing: null });
    expect(hook.result.current.section.title).toBe('About you');

    act(() => hook.result.current.back?.());
    expect(hook.result.current.index).toBe(0);
    act(() => hook.result.current.next());

    hook.rerender({ a: { ...FIRST_DONE, q4: { value: 'Clay nights', values: [] } } });
    act(() => hook.result.current.next());
    expect(onContinue).toHaveBeenCalledTimes(1);
  });
});
