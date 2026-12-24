/**
 * What the Ask AI chat decides without drawing anything: how a refusal reads,
 * what an answer rests on, which keys send, and what is offered next.
 */
import { describe, expect, it } from 'vitest';
import { failureOf, isRetryable, isSendKey, lastFollowUps, leansOnUnwatched, userLine, watchedVideoCount } from '../src/learning-ask/askLogic';
import type { ChatLine, LearningAiSource } from '../src/learning-ask/types';

const source = (tutorialId: string, watched: boolean, startSec = 0): LearningAiSource => ({
  tutorial_id: tutorialId,
  title: `Video ${tutorialId}`,
  portal: 'crm',
  start_sec: startSec,
  snippet: 'words said there',
  watched,
});

const coded = (code: unknown, over: Record<string, unknown> = {}, message = 'Server words') => ({ errors: [{ message, extensions: { code, ...over } }] });

describe('failureOf', () => {
  it.each([
    ['RATE_LIMITED', 'rate'],
    ['AI_LIMIT_REACHED', 'limit'],
    ['AI_FEATURE_DISABLED', 'unavailable'],
    ['AI_NOT_CONFIGURED', 'unavailable'],
    ['FORBIDDEN', 'access'],
    ['UNAUTHENTICATED', 'access'],
    ['NOT_FOUND', 'access'],
    ['BAD_USER_INPUT', 'invalid'],
    ['AI_NETWORK_ERROR', 'generic'],
    ['AI_INVALID_JSON', 'generic'],
  ])('reads the code %s as %s', (code, kind) => {
    expect(failureOf(coded(code)).kind).toBe(kind);
  });

  it('reads an error with no code, a code that is not text, and an error that is not from the server as a plain failure', () => {
    expect(failureOf({ errors: [{ message: 'x', extensions: {} }] }).kind).toBe('generic');
    expect(failureOf(coded(42)).kind).toBe('generic');
    expect(failureOf(new Error('socket hang up'))).toEqual({ kind: 'generic', message: '', minutes: 1 });
    expect(failureOf(undefined).kind).toBe('generic');
  });

  it('is not fooled by a code that names something on every object', () => {
    expect(failureOf(coded('constructor')).kind).toBe('generic');
  });

  it("carries the server's own words and the wait rounded up to whole minutes", () => {
    expect(failureOf(coded('RATE_LIMITED', { retry_after_s: 600 }, 'Slow down'))).toEqual({ kind: 'rate', message: 'Slow down', minutes: 10 });
    expect(failureOf(coded('RATE_LIMITED', { retry_after_s: 61 })).minutes).toBe(2);
  });

  it('waits at least a minute when the wait is missing, zero or not a number', () => {
    expect(failureOf(coded('RATE_LIMITED')).minutes).toBe(1);
    expect(failureOf(coded('RATE_LIMITED', { retry_after_s: 0 })).minutes).toBe(1);
    expect(failureOf(coded('RATE_LIMITED', { retry_after_s: 'soon' })).minutes).toBe(1);
  });
});

describe('isRetryable', () => {
  it('offers "Try again" only for a failure that may pass on its own', () => {
    expect(isRetryable({ kind: 'generic', message: '', minutes: 1 })).toBe(true);
    for (const kind of ['rate', 'limit', 'unavailable', 'access', 'invalid'] as const) {
      expect(isRetryable({ kind, message: '', minutes: 1 })).toBe(false);
    }
  });
});

describe('what an answer rests on', () => {
  it('counts the videos watched once each, however many moments of them are cited', () => {
    expect(watchedVideoCount([source('a', true, 10), source('a', true, 90), source('b', true), source('c', false)])).toBe(2);
    expect(watchedVideoCount([source('c', false)])).toBe(0);
    expect(watchedVideoCount([])).toBe(0);
  });

  it('leans on an unwatched video only when it cites something and says it is not all watched', () => {
    expect(leansOnUnwatched({ sources: [source('a', true)], used_watched_only: false })).toBe(true);
    expect(leansOnUnwatched({ sources: [source('a', true)], used_watched_only: true })).toBe(false);
    expect(leansOnUnwatched({ sources: [], used_watched_only: false })).toBe(false);
  });
});

describe('isSendKey', () => {
  const key = (over: { key?: string; shiftKey?: boolean; isComposing?: boolean }) => ({
    key: over.key ?? 'Enter',
    shiftKey: over.shiftKey ?? false,
    nativeEvent: { isComposing: over.isComposing ?? false } as KeyboardEvent,
  });

  it('sends on Enter', () => {
    expect(isSendKey(key({}))).toBe(true);
  });

  it('does not send on Shift+Enter, on another key, or on the Enter that ends a composition', () => {
    expect(isSendKey(key({ shiftKey: true }))).toBe(false);
    expect(isSendKey(key({ key: 'a' }))).toBe(false);
    expect(isSendKey(key({ isComposing: true }))).toBe(false);
  });
});

describe('the lines of the chat', () => {
  const line = (role: string, followUps: string[]): ChatLine => ({ id: role, role, content: 'x', sources: [], follow_ups: followUps, used_watched_only: true });

  it('shows a question as a line of its own, with no sources', () => {
    expect(userLine('local-1-q', 'How do I call?')).toEqual({ id: 'local-1-q', role: 'user', content: 'How do I call?', sources: [], follow_ups: [], used_watched_only: true });
  });

  it('offers the follow-ups of the last line when it is an answer', () => {
    expect(lastFollowUps([line('user', []), line('assistant', ['And then?', 'Why?'])])).toEqual(['And then?', 'Why?']);
  });

  it('offers none when the chat is empty or ends with a question', () => {
    expect(lastFollowUps([])).toEqual([]);
    expect(lastFollowUps([line('assistant', ['Old']), line('user', [])])).toEqual([]);
  });
});
