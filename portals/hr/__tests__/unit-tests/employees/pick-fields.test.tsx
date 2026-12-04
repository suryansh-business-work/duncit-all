import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { z } from 'zod';
import SuggestField from '../../../src/pages/employees/fields/SuggestField';
import ManagerPickerField from '../../../src/pages/employees/fields/ManagerPickerField';
import { HR_MANAGER_OPTIONS } from '../../../src/lib/employee-queries';
import { renderWithProviders } from '../../testkit';
import { FormHarness, formValues } from './form-harness';

const values = () => formValues(screen.getByTestId('form-values'));

const RAVI = { __typename: 'HrEmployeeRef', id: 'e2', employee_code: 'EMP-0002', name: 'Ravi Kumar', job_title: 'Team Lead' };
const SITA = { __typename: 'HrEmployeeRef', id: 'e3', employee_code: 'EMP-0003', name: 'Sita Rao', job_title: null };

const managersMock: MockedResponse = {
  request: { query: HR_MANAGER_OPTIONS, variables: () => true },
  result: { data: { hrManagerOptions: [RAVI, SITA] } },
  maxUsageCount: Number.POSITIVE_INFINITY,
};

describe('SuggestField', () => {
  const field = <SuggestField name="department" label="Department" options={['Growth', 'Ops']} maxLength={20} testId="hr-department" />;

  it('takes a name HR types that is not on the list', async () => {
    renderWithProviders(<FormHarness defaultValues={{ department: '' }}>{field}</FormHarness>);
    fireEvent.change(screen.getByTestId('hr-department'), { target: { value: 'Sales' } });
    await waitFor(() => expect(values()).toEqual({ department: 'Sales' }));
    expect(screen.getByTestId('hr-department')).toHaveAttribute('maxlength', '20');
  });

  it('stores a configured name picked from the list, and an empty one once cleared', async () => {
    renderWithProviders(<FormHarness defaultValues={{ department: 'Growth' }}>{field}</FormHarness>);
    expect(screen.getByTestId('hr-department')).toHaveValue('Growth');
    fireEvent.mouseDown(screen.getByTestId('hr-department'));
    fireEvent.click(await screen.findByRole('option', { name: 'Ops' }));
    await waitFor(() => expect(values()).toEqual({ department: 'Ops' }));
    // MUI shows the clear button on hover only, so it is found by its label rather than its role.
    fireEvent.click(screen.getByLabelText('Clear'));
    await waitFor(() => expect(values()).toEqual({ department: '' }));
  });

  it('shows an empty box for a stored value that is not text, and the failed rule under it', async () => {
    const schema = z.object({ department: z.string({ error: 'Name a department' }).min(1, 'Name a department') });
    renderWithProviders(<FormHarness defaultValues={{ department: null }} schema={schema}>{field}</FormHarness>);
    expect(screen.getByTestId('hr-department')).toHaveValue('');
    fireEvent.click(screen.getByRole('button', { name: 'check' }));
    expect(await screen.findByText('Name a department')).toBeInTheDocument();
  });
});

describe('ManagerPickerField', () => {
  it('offers current employees by name, code and title, and stores the one picked', async () => {
    renderWithProviders(
      <FormHarness defaultValues={{ manager: null }}>
        <ManagerPickerField name="manager" excludeId="e1" />
      </FormHarness>,
      { mocks: [managersMock] },
    );
    expect(screen.getByText('Search current employees by name, code or title.')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('hr-manager'), { target: { value: 'Ra' } });
    expect(await screen.findByRole('option', { name: 'Ravi Kumar · EMP-0002 · Team Lead' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: 'Sita Rao · EMP-0003' }));
    await waitFor(() => expect(values().manager).toMatchObject({ id: 'e3', employee_code: 'EMP-0003', name: 'Sita Rao', job_title: null }));
    expect(screen.getByTestId('hr-manager')).toHaveValue('Sita Rao · EMP-0003');
  });

  it('marks the stored manager as the selected option when the list opens again', async () => {
    renderWithProviders(
      <FormHarness defaultValues={{ manager: { id: 'e2', employee_code: 'EMP-0002', name: 'Ravi Kumar', job_title: 'Team Lead' } }}>
        <ManagerPickerField name="manager" excludeId={null} />
      </FormHarness>,
      { mocks: [managersMock] },
    );
    expect(screen.getByTestId('hr-manager')).toHaveValue('Ravi Kumar · EMP-0002 · Team Lead');
    fireEvent.mouseDown(screen.getByTestId('hr-manager'));
    const listbox = await screen.findByRole('listbox');
    await waitFor(() => expect(within(listbox).getByRole('option', { name: 'Ravi Kumar · EMP-0002 · Team Lead' })).toHaveAttribute('aria-selected', 'true'));
    expect(within(listbox).getByRole('option', { name: 'Sita Rao · EMP-0003' })).toHaveAttribute('aria-selected', 'false');
  });

  it('shows the failed rule in place of the search hint', async () => {
    const schema = z.object({ manager: z.object({ id: z.string() }, { error: 'Pick who they report to' }) });
    renderWithProviders(
      <FormHarness defaultValues={{ manager: null }} schema={schema}>
        <ManagerPickerField name="manager" excludeId={null} />
      </FormHarness>,
      { mocks: [managersMock] },
    );
    fireEvent.click(screen.getByRole('button', { name: 'check' }));
    expect(await screen.findByText('Pick who they report to')).toBeInTheDocument();
    expect(screen.queryByText('Search current employees by name, code or title.')).not.toBeInTheDocument();
  });
});
