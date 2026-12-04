import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import type { DocumentNode } from 'graphql';
import {
  ADD_HR_COMPENSATION,
  CANCEL_HR_EXIT,
  CHANGE_HR_JOB,
  REHIRE_HR_EMPLOYEE,
  REMOVE_HR_COMPENSATION,
  RESTORE_HR_ACCESS,
  SCHEDULE_HR_EXIT,
  UPDATE_HR_BANK,
  UPDATE_HR_PERSONAL,
} from '../../../src/lib/employee-queries';
import { useProfileActions, type ProfileActions } from '../../../src/pages/employees/profile/useProfileActions';
import type { HrEmployeeRecord } from '@duncit/utils';
import type { BankOutput } from '../../../src/pages/employees/profile/dialogs/bank-form';
import type { ExitOutput } from '../../../src/pages/employees/profile/dialogs/exit-form';
import type { JobChangeOutput } from '../../../src/pages/employees/profile/dialogs/job-change-form';
import type { PayOutput } from '../../../src/pages/employees/profile/dialogs/pay-form';
import type { PersonalOutput } from '../../../src/pages/employees/profile/dialogs/personal-form';
import type { RehireOutput } from '../../../src/pages/employees/profile/dialogs/rehire-form';
import { collectToasts, compensationRecord, employeeRecord, refusal } from '../../mocks';

const employee = employeeRecord({ id: 'e7', revision: 5 });
const PERSONAL: PersonalOutput = { first_name: 'Meera', last_name: 'Nair', gender: null, date_of_birth: null, personal_email: null, phone_extension: null, phone_number: null, current_address: null, permanent_address: null, emergency_contact: null };
const JOB: RehireOutput['job'] = { job_title: 'Lead', department: 'Growth', work_location: null, manager_id: null, employment_type: 'FULL_TIME', date_of_joining: '2026-01-05', probation_end_date: null, notice_period_days: 30, work_email: null };
const PAY: PayOutput = { currency: 'INR', effective_from: '2027-01-01', reason: 'REVISION', note: null, components: [{ label: 'Basic', type: 'EARNING', monthly_amount: 45000, target_linked: false }] };
const BANK: BankOutput = { account_holder_name: 'Meera Nair', account_number: '123456789012', ifsc: 'HDFC0001234', bank_name: 'HDFC', pan: null, uan: null };
const EXIT: ExitOutput = { exit_type: 'RESIGNATION', resignation_date: '2026-12-01', last_working_day: '2026-12-31', reason: null, eligible_for_rehire: true };
const REHIRE: RehireOutput = { job: JOB, note: null };
const JOB_CHANGE: JobChangeOutput = { job: JOB, reason: 'PROMOTION', effective_date: '2026-12-01', note: null };

const answered = (query: DocumentNode, variables: Record<string, unknown>, data: Record<string, unknown>): MockedResponse => ({ request: { query, variables }, result: { data } });

function hook(mocks: MockedResponse[], record: HrEmployeeRecord | null = employee) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MockedProvider mocks={mocks} mockLinkDefaultOptions={{ delay: 0 }}>
      {children}
    </MockedProvider>
  );
  return renderHook(() => useProfileActions(record), { wrapper }).result.current;
}

describe('useProfileActions', () => {
  const toasts = collectToasts();
  beforeEach(toasts.start);
  afterEach(() => {
    toasts.stop();
    toasts.toasts.length = 0;
  });

  const cases: [string, (actions: ProfileActions) => Promise<boolean>, MockedResponse, string][] = [
    ['saves personal details against the revision on screen', (a) => a.updatePersonal(PERSONAL), answered(UPDATE_HR_PERSONAL, { id: 'e7', input: PERSONAL, expectedRevision: 5 }, { updateHrEmployeePersonal: employee }), 'Saved'],
    ['changes the job, the revision inside the input', (a) => a.changeJob(JOB_CHANGE), answered(CHANGE_HR_JOB, { id: 'e7', input: { ...JOB_CHANGE, expected_revision: 5 } }, { changeHrEmployeeJob: employee }), 'Saved'],
    ['adds a pay revision for the employee', (a) => a.addPay(PAY), answered(ADD_HR_COMPENSATION, { employeeId: 'e7', input: PAY }, { addHrCompensation: compensationRecord() }), 'Pay revision added'],
    ['withdraws an upcoming pay revision by its own id', (a) => a.removePay('c9'), answered(REMOVE_HR_COMPENSATION, { id: 'c9' }, { removeHrCompensation: true }), 'Pay revision withdrawn'],
    ['saves bank details against the revision on screen', (a) => a.updateBank(BANK), answered(UPDATE_HR_BANK, { id: 'e7', input: BANK, expectedRevision: 5 }, { updateHrEmployeeBank: employee }), 'Saved'],
    ['records an exit', (a) => a.scheduleExit(EXIT), answered(SCHEDULE_HR_EXIT, { id: 'e7', input: { ...EXIT, expected_revision: 5 } }, { scheduleHrEmployeeExit: employee }), 'Exit recorded'],
    ['cancels an exit', (a) => a.cancelExit(), answered(CANCEL_HR_EXIT, { id: 'e7', expectedRevision: 5 }, { cancelHrEmployeeExit: employee }), 'Exit cancelled'],
    ['rehires a leaver', (a) => a.rehire(REHIRE), answered(REHIRE_HR_EMPLOYEE, { id: 'e7', input: { ...REHIRE, expected_revision: 5 } }, { rehireHrEmployee: employee }), 'Rehired'],
    ['restores Employee console access', (a) => a.restoreAccess(), answered(RESTORE_HR_ACCESS, { id: 'e7' }, { restoreHrEmployeeAccess: employee }), 'Employee access restored'],
  ];

  it.each(cases)('%s', async (_name, act, mock, toast) => {
    await expect(act(hook([mock]))).resolves.toBe(true);
    expect(toasts.toasts).toEqual([{ message: toast, severity: 'success' }]);
  });

  it('resolves false and says so when another HR tab saved first', async () => {
    const lost = { request: { query: UPDATE_HR_BANK, variables: { id: 'e7', input: BANK, expectedRevision: 5 } }, result: refusal('This record changed since you opened it', 'CONFLICT') };
    await expect(hook([lost]).updateBank(BANK)).resolves.toBe(false);
    expect(toasts.toasts).toEqual([{ message: 'This record changed since you opened it', severity: 'error' }]);
  });

  it('writes against an empty id and revision 0 before the record has loaded, which the server refuses', async () => {
    const refused = { request: { query: RESTORE_HR_ACCESS, variables: { id: '' } }, result: refusal('Employee not found', 'NOT_FOUND') };
    await expect(hook([refused], null).restoreAccess()).resolves.toBe(false);
    expect(toasts.toasts).toEqual([{ message: 'Employee not found', severity: 'error' }]);
  });
});
