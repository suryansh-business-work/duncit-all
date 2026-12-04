import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { Route, useParams } from 'react-router';
import { formatDay } from '@duncit/app-settings';
import type { HrEmployeeRecord } from '@duncit/utils';
import EmployeesTable from '../../../src/pages/employees/list/EmployeesTable';
import { HR_EMPLOYEES_TABLE } from '../../../src/lib/employee-queries';
import { STUB_PAGE_VARIABLES } from '../../mocks/table-stub';
import { renderWithProviders } from '../../testkit';
import { employeeRecord } from '../../mocks';

vi.mock('@duncit/table', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/table')>()),
  DuncitTable: (await import('../../mocks/table-stub')).StubTable,
}));

const tableMock = (rows: HrEmployeeRecord[]): MockedResponse => ({
  request: { query: HR_EMPLOYEES_TABLE, variables: STUB_PAGE_VARIABLES },
  result: { data: { hrEmployeesTable: { __typename: 'HrEmployeeTablePage', total: rows.length, page: 1, page_size: 100, rows } } },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

function Profile() {
  return <div>PROFILE {useParams().id}</div>;
}

describe('EmployeesTable', () => {
  const manager = { __typename: 'HrEmployeeRef', id: 'e1', employee_code: 'EMP-0001', name: 'Meera Nair', job_title: 'Community Manager' };
  const ravi = employeeRecord({
    id: 'e2',
    employee_code: 'EMP-0002',
    full_name: 'Ravi Kumar',
    status: 'ON_NOTICE',
    job: { ...employeeRecord().job, job_title: 'Analyst', department: null, manager_id: 'e1', manager, employment_type: 'CONTRACT', date_of_joining: '2026-04-01' },
  });

  it('lists each record with its department, manager, type, joining day and status, a dash for what is missing', async () => {
    renderWithProviders(<EmployeesTable />, { mocks: [tableMock([employeeRecord(), ravi])] });
    const meeraRow = await screen.findByRole('row', { name: /EMP-0001/ });
    const cells = (row: HTMLElement) => within(row).getAllByRole('cell').slice(1, 7).map((cell) => cell.dataset.value);
    expect(cells(meeraRow)).toEqual(['Community Manager', 'Growth', '—', 'Full time', formatDay('2026-01-05'), 'Active']);
    expect(cells(screen.getByRole('row', { name: /EMP-0002/ }))).toEqual(['Analyst', '—', 'Meera Nair', 'Contract', formatDay('2026-04-01'), 'On notice']);
  });

  it('opens the profile of the row clicked', async () => {
    renderWithProviders(<></>, {
      mocks: [tableMock([employeeRecord(), ravi])],
      routes: (
        <>
          <Route path="/" element={<EmployeesTable />} />
          <Route path="/employees/:id" element={<Profile />} />
        </>
      ),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'open e2' }));
    expect(await screen.findByText('PROFILE e2')).toBeInTheDocument();
  });

  it('says there are no employees yet', async () => {
    renderWithProviders(<EmployeesTable />, { mocks: [tableMock([])] });
    expect(await screen.findByText('No employees yet. Add the first one.')).toBeInTheDocument();
  });
});
