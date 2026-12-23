import { describe, expect, it } from 'vitest';
import { FAILURE_MESSAGES, MeetFailure, WorkerError, conflict, notFound } from '../src/errors.ts';

describe('WorkerError', () => {
  it('carries a code, a status (400 by default) and field errors', () => {
    const plain = new WorkerError('BAD', 'Bad request');
    expect([plain.name, plain.code, plain.status, plain.fields, plain.message]).toEqual(['WorkerError', 'BAD', 400, [], 'Bad request']);
    const detailed = new WorkerError('INVALID_REQUEST', 'id: wrong', 400, [{ path: 'id', message: 'wrong' }]);
    expect(detailed.fields).toEqual([{ path: 'id', message: 'wrong' }]);
  });

  it('has shorthands for 404 and 409', () => {
    expect(notFound('Session')).toMatchObject({ code: 'NOT_FOUND', status: 404, message: 'Session not found' });
    expect(conflict('DUPLICATE', 'Exists')).toMatchObject({ code: 'DUPLICATE', status: 409, message: 'Exists' });
  });
});

describe('MeetFailure', () => {
  it('says the plain message of its code unless given another', () => {
    const failure = new MeetFailure('DENIED');
    expect([failure.name, failure.code, failure.message]).toEqual(['MeetFailure', 'DENIED', FAILURE_MESSAGES.DENIED]);
    expect(new MeetFailure('INTERNAL', 'Google Meet did not open').message).toBe('Google Meet did not open');
  });

  it('has a sentence for every code', () => {
    for (const message of Object.values(FAILURE_MESSAGES)) expect(message.length).toBeGreaterThan(10);
  });
});
