import { describe, expect, it } from 'vitest';
import { clearResume, firstView, loadResume, saveResume, type SurveyStore } from './session';

const memoryStore = (): SurveyStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (name) => data.get(name) ?? null,
    setItem: (name, value) => {
      data.set(name, value);
    },
    removeItem: (name) => {
      data.delete(name);
    },
  };
};

const refusingStore: SurveyStore = {
  getItem: () => {
    throw new Error('denied');
  },
  setItem: () => {
    throw new Error('quota');
  },
  removeItem: () => {
    throw new Error('denied');
  },
};

describe('a view of the survey', () => {
  it('counts once a tab, per survey', () => {
    const store = memoryStore();
    expect([firstView(store, 'AAAAAAAAAA'), firstView(store, 'AAAAAAAAAA'), firstView(store, 'BBBBBBBBBB')]).toEqual([true, false, true]);
  });

  it('still counts when storage refuses, rather than breaking the page', () => {
    expect(firstView(refusingStore, 'AAAAAAAAAA')).toBe(true);
  });
});

describe('resuming after a reload', () => {
  const resume = {
    session: { response_id: 'r1', token: 't1' },
    answers: { a: { value: 'hi' } },
    step: 3,
    submitted: { email: 'riya@example.com', needsCode: true },
  };

  it('brings back the response, the answers, the screen and the submit', () => {
    const store = memoryStore();
    saveResume(store, 'AAAAAAAAAA', resume);
    expect(loadResume(store, 'AAAAAAAAAA')).toEqual(resume);
    expect(loadResume(store, 'BBBBBBBBBB')).toEqual({ session: null, answers: {}, step: 0, submitted: null });
  });

  it('hands out a fresh empty resume each time, so answers filled into one never show up in the next', () => {
    const store = memoryStore();
    const first = loadResume(store, 'AAAAAAAAAA');
    first.answers.q1 = { value: 'typed on the first page' };
    store.setItem('duncit.survey.BBBBBBBBBB.resume', '[1, 2]');
    expect(loadResume(store, 'AAAAAAAAAA').answers).toEqual({});
    expect(loadResume(store, 'BBBBBBBBBB').answers).toEqual({});
  });

  it('forgets a finished response', () => {
    const store = memoryStore();
    saveResume(store, 'AAAAAAAAAA', resume);
    clearResume(store, 'AAAAAAAAAA');
    expect(loadResume(store, 'AAAAAAAAAA').session).toBeNull();
  });

  it('ignores whatever part of a stored resume is not what it wrote', () => {
    const store = memoryStore();
    store.setItem(
      'duncit.survey.AAAAAAAAAA.resume',
      JSON.stringify({ session: { response_id: '', token: 't' }, answers: ['x'], step: 1.5, submitted: { email: 3, needsCode: false } })
    );
    expect(loadResume(store, 'AAAAAAAAAA')).toEqual({ session: null, answers: {}, step: 0, submitted: { email: null, needsCode: false } });
    store.setItem('duncit.survey.AAAAAAAAAA.resume', JSON.stringify({ session: 'x', step: -2, submitted: { needsCode: 'yes' } }));
    expect(loadResume(store, 'AAAAAAAAAA')).toEqual({ session: null, answers: {}, step: 0, submitted: null });
  });

  it('starts fresh from a broken or foreign value', () => {
    const store = memoryStore();
    for (const raw of ['{broken', '[1,2]', '"text"']) {
      store.setItem('duncit.survey.AAAAAAAAAA.resume', raw);
      expect(loadResume(store, 'AAAAAAAAAA')).toEqual({ session: null, answers: {}, step: 0, submitted: null });
    }
  });

  it('costs only the resume when storage refuses', () => {
    expect(() => saveResume(refusingStore, 'AAAAAAAAAA', resume)).not.toThrow();
    expect(() => clearResume(refusingStore, 'AAAAAAAAAA')).not.toThrow();
    expect(loadResume(refusingStore, 'AAAAAAAAAA')).toEqual({ session: null, answers: {}, step: 0, submitted: null });
  });
});
