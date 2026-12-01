import { describe, expect, it } from 'vitest';
import { WorkerError, conflict, firstLine, notFound } from '../src/errors.ts';

describe('WorkerError', () => {
  it('carries a code, a sentence and a status, and is a bad request unless told otherwise', () => {
    const error = new WorkerError('INVALID', 'Not accepted');
    expect(error).toBeInstanceOf(Error);
    expect({ name: error.name, code: error.code, message: error.message, status: error.status }).toEqual({
      name: 'WorkerError',
      code: 'INVALID',
      message: 'Not accepted',
      status: 400,
    });
    expect(new WorkerError('GONE', 'Gone', 410).status).toBe(410);
  });

  it('names what was not found, and what is in the way', () => {
    expect(notFound('Session')).toMatchObject({ code: 'NOT_FOUND', message: 'Session not found', status: 404 });
    expect(conflict('BUSY', 'Busy')).toMatchObject({ code: 'BUSY', message: 'Busy', status: 409 });
  });
});

describe('firstLine', () => {
  it('drops the call log Playwright appends', () => {
    expect(firstLine(new Error('page.click: Timeout\nCall log:\n  - waiting for secret'))).toBe('page.click: Timeout');
  });

  it('reads anything that was thrown', () => {
    expect(firstLine('plain words')).toBe('plain words');
    expect(firstLine(undefined)).toBe('undefined');
  });

  it('keeps at most 300 characters', () => {
    expect(firstLine(new Error('x'.repeat(301)))).toBe('x'.repeat(300));
  });
});
