/**
 * Finance › Payroll › one run: the history — the server's append-only record of
 * what happened to the run, who did it and their note.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { resetTableControls, tableControls } from './mocks/table';
import { resetUserContext, userContextControls } from './mocks/user-context';
import { mountRun, runBase } from '../payroll-dom';
import { historyErrorMock, makeEvent, makeReleasedRun, runMock, settingsMock } from '../mocks/payroll.mock';

beforeEach(() => {
  resetTableControls();
  resetUserContext();
  tableControls.rowsByKey = { hrPayrollLinesTable: [] };
  userContextControls.user = { user_id: 'user-fin-ravi', roles: ['FINANCE_MANAGER'] };
});

describe('the run history', () => {
  it('lists each step in the shared HR words with who took it and their note, and an unknown step as the server names it', async () => {
    mountRun(
      runBase(makeReleasedRun(), true, [
        makeEvent({ id: 'e3', action: 'ARCHIVED', actor: 'Payroll scheduler' }),
        makeEvent({ id: 'e2', action: 'RELEASED', actor: 'Ravi Menon', note: 'Pay on time' }),
        makeEvent({ id: 'e1', action: 'APPROVED', actor: 'Asha Rao' }),
      ]),
    );
    expect(await screen.findByRole('heading', { name: 'History' })).toBeInTheDocument();
    expect(await screen.findByText('Released by Finance · Ravi Menon')).toBeInTheDocument();
    expect(screen.getByText('Approved by HR · Asha Rao')).toBeInTheDocument();
    // A step this console has no words for yet is shown as the server names it, never dropped.
    expect(screen.getByText('ARCHIVED · Payroll scheduler')).toBeInTheDocument();
    expect(screen.getByText(/ · Pay on time$/)).toBeInTheDocument();
  });

  it('says when nothing has happened yet', async () => {
    mountRun(runBase(makeReleasedRun(), true, []));
    expect(await screen.findByText('Nothing has happened to this payroll yet.')).toBeInTheDocument();
  });

  it('says when the history cannot be read', async () => {
    mountRun([runMock(makeReleasedRun()), settingsMock(), historyErrorMock()]);
    expect(await screen.findByText('Could not load the history: History unavailable')).toBeInTheDocument();
  });
});
