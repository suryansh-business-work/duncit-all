import { describe, expect, it } from 'vitest';
import { describeSlot } from '../src/slots';
import { doneSummary, progressLabel, progressPosition } from '../src/views';
import { copy } from './fixtures';

describe('progressLabel', () => {
  it('names each counted step, and calls both code steps "Verify"', () => {
    expect(progressLabel('category', copy)).toBe(copy.stepCategory);
    expect(progressLabel('survey', copy)).toBe(copy.stepSurvey);
    expect(progressLabel('slot', copy)).toBe(copy.stepSlot);
    expect(progressLabel('details', copy)).toBe(copy.stepDetails);
    expect(progressLabel('email', copy)).toBe(copy.stepVerify);
    expect(progressLabel('whatsapp', copy)).toBe(copy.stepVerify);
  });
});

describe('progressPosition', () => {
  const steps = ['category', 'slot', 'details', 'email'] as const;

  it('counts from one and labels the step the visitor is on', () => {
    expect(progressPosition(steps, 0, copy)).toEqual({ position: 1, total: 4, label: copy.stepCategory });
    expect(progressPosition(steps, 2, copy)).toEqual({ position: 3, total: 4, label: copy.stepDetails });
  });

  it('never counts past the last step, so a finished or unknown step stays on the last one', () => {
    expect(progressPosition(steps, 4, copy)).toEqual({ position: 4, total: 4, label: copy.stepVerify });
    expect(progressPosition(steps, 9, copy)).toEqual({ position: 4, total: 4, label: copy.stepVerify });
  });
});

describe('doneSummary', () => {
  const PICKED = '2030-01-07T06:00:00.000Z';
  const SERVER = '2030-01-08T09:00:00.000Z';

  it("tells the server's time over the picked one, and an account booking from a guest one", () => {
    const booked = doneSummary({ booked_as: 'NEW_ACCOUNT', meeting: { id: 'm1', request_no: 'DUN-1', requested_at: SERVER } }, PICKED);
    expect(booked).toEqual({ when: describeSlot(SERVER), withAccount: true });
    expect(booked.when).not.toBe(describeSlot(PICKED));
  });

  it('falls back to the picked slot when the server sent no time, and a guest has no account', () => {
    expect(doneSummary({ booked_as: 'GUEST', meeting: { id: 'm1', request_no: null, requested_at: null } }, PICKED)).toEqual({ when: describeSlot(PICKED), withAccount: false });
    expect(doneSummary({ booked_as: 'ACCOUNT', meeting: { id: 'm1', request_no: null, requested_at: null } }, PICKED).withAccount).toBe(true);
  });
});
