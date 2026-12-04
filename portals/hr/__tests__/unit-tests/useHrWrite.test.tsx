import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useHrWrite } from '../../src/lib/useHrWrite';
import { collectToasts } from '../mocks';

/** A write the server refused the way Apollo 4 throws it: one error carrying the GraphQL errors. */
const refused = (message: string, code?: string) => Object.assign(new Error('refused'), { errors: [{ message, extensions: code ? { code } : {} }] });

describe('useHrWrite', () => {
  const toasts = collectToasts();
  beforeEach(toasts.start);
  afterEach(() => {
    toasts.stop();
    toasts.toasts.length = 0;
  });

  const run = (write: () => Promise<unknown>) => renderHook(() => useHrWrite()).result.current('approve', write, 'hrEmployee.toast.saved');

  it('resolves to what the write returned and says it saved', async () => {
    await expect(run(async () => ({ id: 'run-1' }))).resolves.toEqual({ id: 'run-1' });
    expect(toasts.toasts).toEqual([{ message: 'Saved', severity: 'success' }]);
  });

  it('resolves to null when the write returned nothing, still telling the person it saved', async () => {
    await expect(run(async () => undefined)).resolves.toBeNull();
    expect(toasts.toasts).toEqual([{ message: 'Saved', severity: 'success' }]);
  });

  it('shows the server sentence for a lost race, or the reload message when it has none', async () => {
    await expect(run(async () => Promise.reject(refused('Payroll changed in another tab', 'CONFLICT')))).resolves.toBeNull();
    await expect(run(async () => Promise.reject(refused('', 'CONFLICT')))).resolves.toBeNull();
    expect(toasts.toasts).toEqual([
      { message: 'Payroll changed in another tab', severity: 'error' },
      { message: 'Someone else changed this record. Reload it and try again.', severity: 'error' },
    ]);
  });

  it('shows the rule a refused write broke, for the codes written for people', async () => {
    await run(async () => Promise.reject(refused('Only a draft payroll can be approved', 'BAD_USER_INPUT')));
    await run(async () => Promise.reject(refused('You cannot decide your own leave request', 'FORBIDDEN')));
    expect(toasts.toasts.map((toast) => toast.message)).toEqual(['Only a draft payroll can be approved', 'You cannot decide your own leave request']);
  });

  it('falls back to the retry message for an empty sentence, an internal code, no code or a network failure', async () => {
    await run(async () => Promise.reject(refused('', 'NOT_FOUND')));
    await run(async () => Promise.reject(refused('Mongo write concern failed', 'INTERNAL_SERVER_ERROR')));
    await run(async () => Promise.reject(refused('Something')));
    await run(async () => Promise.reject(new TypeError('Failed to fetch')));
    expect(toasts.toasts).toEqual(Array.from({ length: 4 }, () => ({ message: 'That did not save. Try again.', severity: 'error' })));
  });
});
