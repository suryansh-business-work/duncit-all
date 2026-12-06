// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fill } from '../copy';
import { DoneStep } from '../DoneStep';
import type { Booking } from '../operations';
import { describeSlot } from '../slots';
import { copy } from './fixtures';

const SLOT = '2030-01-07T06:00:00.000Z';
const booking = (patch: Partial<Booking> = {}): Booking => ({
  booked_as: 'GUEST',
  meeting: { id: 'm1', request_no: 'DUN-HOST-7', requested_at: '2030-01-08T09:00:00.000Z' },
  ...patch,
});

const renderDone = (b: Booking) => render(<DoneStep booking={b} slot={SLOT} email="asha@example.com" copy={copy} appUrl="https://app.test" homeUrl="/" />);

describe('DoneStep', () => {
  it("confirms a guest's call at the time the server booked, with the number to quote", () => {
    renderDone(booking());

    expect(screen.getByRole('heading', { name: copy.doneHeading })).toHaveFocus();
    expect(screen.getByText(fill(copy.doneText, { when: describeSlot('2030-01-08T09:00:00.000Z'), email: 'asha@example.com' }))).toBeInTheDocument();
    expect(screen.getByText(fill(copy.doneRequest, { number: 'DUN-HOST-7' }))).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: copy.doneApp })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: copy.doneHome })).toHaveAttribute('href', '/');
  });

  it('points a visitor with an account to the app, and falls back to the slot they picked', () => {
    renderDone(booking({ booked_as: 'NEW_ACCOUNT', meeting: { id: 'm1', request_no: null, requested_at: null } }));

    expect(screen.getByText(fill(copy.doneText, { when: describeSlot(SLOT), email: 'asha@example.com' }))).toBeInTheDocument();
    expect(screen.getByText(fill(copy.doneAccount, { email: 'asha@example.com' }))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: copy.doneApp })).toHaveAttribute('href', 'https://app.test');
    expect(screen.queryByText(fill(copy.doneRequest, { number: '' }))).not.toBeInTheDocument();
  });
});
