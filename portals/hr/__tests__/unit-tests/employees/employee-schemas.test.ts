import { describe, expect, it } from 'vitest';
import type { HrSettingsRecord } from '@duncit/utils';
import {
  EMPTY_PERSONAL,
  bankValuesFrom,
  emptyJob,
  jobValuesFrom,
  personalValuesFrom,
  suggestedProbationEnd,
} from '../../../src/pages/employees/fields/employee-fields.defaults';
import { personalSchema } from '../../../src/pages/employees/fields/employee-fields.schema';
import { hireSchema, initialHireValues } from '../../../src/pages/employees/hire/hire-employee';
import type { HireFormValues } from '../../../src/pages/employees/hire/hire-employee';
import { rehireSchema } from '../../../src/pages/employees/profile/dialogs/rehire-form/rehire.schema';
import { employeeRecord } from '../../mocks';

type Translate = Parameters<typeof hireSchema>[0];
const t = ((key: string) => key) as Translate;

describe('employee field defaults', () => {
  it('reads a record with no gender or birth date as empty boxes', () => {
    const personal = { ...employeeRecord().personal, gender: null, date_of_birth: null };
    expect(personalValuesFrom(personal)).toMatchObject({ first_name: 'Meera', last_name: 'Nair', gender: '', date_of_birth: '' });
  });

  it('starts a blank job with no notice period when there are no HR settings', () => {
    expect(emptyJob(null)).toMatchObject({ notice_period_days: '0', employment_type: 'FULL_TIME', manager: null });
    expect(emptyJob({ default_notice_period_days: 45 }).notice_period_days).toBe('45');
  });

  it('turns a stored job into form values, empty boxes for what is not set', () => {
    const manager = { id: 'e2', employee_code: 'EMP-0002', name: 'Ravi Kumar', job_title: null };
    expect(jobValuesFrom({ ...employeeRecord().job, manager, probation_end_date: '2026-04-05', work_email: 'meera@duncit.com' })).toEqual({
      job_title: 'Community Manager',
      department: 'Growth',
      work_location: 'Bengaluru',
      manager,
      employment_type: 'FULL_TIME',
      date_of_joining: '2026-01-05',
      probation_end_date: '2026-04-05',
      notice_period_days: '30',
      work_email: 'meera@duncit.com',
    });
    expect(jobValuesFrom({ ...employeeRecord().job, department: null, work_location: null })).toMatchObject({ department: '', work_location: '', probation_end_date: '', work_email: '' });
  });

  it('suggests a probation end only with both a joining day and a positive number of months', () => {
    expect(suggestedProbationEnd('2026-01-31', 1)).toBe('2026-02-28');
    expect(suggestedProbationEnd('2026-01-31', 0)).toBe('');
    expect(suggestedProbationEnd('', 3)).toBe('');
    expect(suggestedProbationEnd('not-a-day', 3)).toBe('');
  });

  it('keeps the stored, non-secret bank details and leaves the sealed ones empty', () => {
    const stored = { account_holder_name: 'Meera Nair', account_number_masked: 'XXXX1234', ifsc: 'HDFC0001234', bank_name: 'HDFC', pan_masked: 'XXXXX234F', uan: '100200300400' };
    expect(bankValuesFrom(stored)).toEqual({ account_holder_name: 'Meera Nair', account_number: '', ifsc: 'HDFC0001234', bank_name: 'HDFC', pan: '', uan: '100200300400' });
    const none = { account_holder_name: null, account_number_masked: null, ifsc: null, bank_name: null, pan_masked: null, uan: null };
    expect(bankValuesFrom(none)).toEqual({ account_holder_name: '', account_number: '', ifsc: '', bank_name: '', pan: '', uan: '' });
  });
});

describe('personalSchema minimum age', () => {
  const person = (date_of_birth: string) => ({ ...EMPTY_PERSONAL, first_name: 'Meera', last_name: 'Nair', date_of_birth });

  it('counts a birthday later this month as not yet reached', () => {
    // 14 the day after: on 14 June 2026 someone born 15 June 2012 is still 13.
    const result = personalSchema(t, '2026-06-14').safeParse(person('2012-06-15'));
    expect(result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'))).toEqual(['date_of_birth']);
  });

  it('accepts someone whose 14th birthday is today', () => {
    expect(personalSchema(t, '2026-06-15').parse(person('2012-06-15')).date_of_birth).toBe('2012-06-15');
  });
});

const SETTINGS: HrSettingsRecord = {
  employee_code_prefix: 'EMP',
  employee_code_digits: 4,
  next_employee_code: 'EMP-0001',
  default_currency: 'INR',
  default_notice_period_days: 30,
  default_probation_months: 3,
  departments: [],
  work_locations: [],
  salary_template: [],
  updated_at: null,
};

function newAccountHire(over: Partial<HireFormValues> = {}): HireFormValues {
  const base = initialHireValues(SETTINGS, null);
  return {
    ...base,
    account_mode: 'NEW',
    new_email: 'asha@x.com',
    personal: { ...base.personal, first_name: 'Asha', last_name: 'Iyer' },
    job: { ...base.job, job_title: 'Analyst', date_of_joining: '2026-03-01' },
    include_pay: false,
    ...over,
  };
}

const messages = (values: HireFormValues) => {
  const result = hireSchema(t).safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
};

describe('hireSchema for someone new to Duncit', () => {
  it('sends the phone and its dial code with the new account', () => {
    const parsed = hireSchema(t).parse(newAccountHire({ new_phone_number: '9876543210', new_phone_extension: '+44' }));
    expect(parsed.new_account).toEqual({ email: 'asha@x.com', phone_number: '9876543210', phone_extension: '+44' });
    expect(parsed.account_user_id).toBeNull();
  });

  it('refuses a phone that is not 6 to 15 digits and a dial code that is not like +91', () => {
    expect(messages(newAccountHire({ new_phone_number: '12345', new_phone_extension: '91-1' }))).toEqual([
      'new_phone_number:hrEmployee.form.phoneInvalid',
      'new_phone_extension:hrEmployee.form.dialCodeInvalid',
    ]);
  });

  it('starts the first name from the account name, even when the name is one word', () => {
    expect(initialHireValues(SETTINGS, { id: 'u1', name: 'Madonna', email: null }).personal).toMatchObject({ first_name: 'Madonna', last_name: '' });
  });
});

describe('rehireSchema', () => {
  const job = { ...emptyJob(SETTINGS), job_title: 'Analyst', date_of_joining: '2026-08-01' };

  it('keeps the note HR wrote, trimmed', () => {
    expect(rehireSchema(t, '2026-06-30').parse({ job, note: '  Came back after a break  ' }).note).toBe('Came back after a break');
  });

  it('sends no note when none was written, and needs the new joining day after the last working day', () => {
    expect(rehireSchema(t, null).parse({ job, note: '' }).note).toBeNull();
    const refused = rehireSchema(t, '2026-08-01').safeParse({ job, note: '' });
    expect(refused.success ? [] : refused.error.issues.map((issue) => issue.message)).toEqual(['hrEmployee.form.rejoinAfterExit']);
  });
});
