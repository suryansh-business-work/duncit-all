import { answerToRecord, askToRecord, callConnected, callOver, callResumed, inCall, takeConsent } from '../../staffCallConsent';

/** Ids are fresh per test: the maps live as long as the process. */
let n = 0;
let a: string;
let b: string;
beforeEach(() => {
  n += 1;
  a = `a${n}`;
  b = `b${n}`;
  callConnected(a, b);
});

it('keeps a yes to a question that was asked, once', () => {
  expect(askToRecord(a, b)).toBe(true);
  expect(answerToRecord(b, a, true)).toBe(true);
  callOver(a, b);
  expect(takeConsent(b, a)).toEqual({ requested_by: a, granted_by: b, granted_at: expect.any(Date) });
  expect(takeConsent(a, b)).toBeNull();
});

it('keeps nothing for a no', () => {
  askToRecord(a, b);
  expect(answerToRecord(b, a, false)).toBe(true);
  expect(takeConsent(a, b)).toBeNull();
});

it('refuses a yes nobody asked for, and a yes to your own question', () => {
  expect(answerToRecord(b, a, true)).toBe(false);
  askToRecord(a, b);
  expect(answerToRecord(a, b, true)).toBe(false);
  expect(takeConsent(a, b)).toBeNull();
});

it('takes one answer per question', () => {
  askToRecord(a, b);
  answerToRecord(b, a, false);
  expect(answerToRecord(b, a, true)).toBe(false);
  expect(takeConsent(a, b)).toBeNull();
});

it('lets nobody ask or answer outside a call', () => {
  askToRecord(a, b);
  callOver(b, a);
  expect(inCall(a, b)).toBe(false);
  expect(answerToRecord(b, a, true)).toBe(false);
  expect(askToRecord(a, b)).toBe(false);
  expect(askToRecord(a, 'somebody-else')).toBe(false);
});

it('carries no yes into the next call', () => {
  askToRecord(a, b);
  answerToRecord(b, a, true);
  callOver(a, b);
  callConnected(b, a);
  expect(takeConsent(a, b)).toBeNull();
});

it('is back on the call only when both browsers say so', () => {
  callOver(a, b);
  callResumed(a, b);
  expect(inCall(a, b)).toBe(false);
  callResumed(b, a);
  expect(inCall(a, b)).toBe(true);
});

it('leaves another call alone when an old one is ended', () => {
  callConnected(a, `c${n}`);
  callOver(b, a);
  expect(inCall(a, `c${n}`)).toBe(true);
});
