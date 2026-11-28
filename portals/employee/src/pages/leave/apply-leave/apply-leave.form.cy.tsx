import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../../../../__tests__/testkit';
import { MY_LEAVE_PREVIEW, type LeaveTypeOption } from '../queries';
import { ApplyLeaveForm } from '.';

vi.mock('@mui/x-date-pickers/DatePicker', async () => ({
  DatePicker: (await import('../../../../__tests__/mocks/date-picker.mock')).TextDatePicker,
}));

const REQUEST_ID = '00000000-0000-4000-8000-0000000000a1';
const TYPES: LeaveTypeOption[] = [
  { id: 'lt-cl', name: 'Casual leave', paid: true, allow_half_day: true },
  { id: 'lt-lwp', name: 'Leave without pay', paid: false, allow_half_day: false },
];

const previewMock = (input: Record<string, unknown>, preview: Record<string, unknown> | null): MockedResponse => ({
  request: { query: MY_LEAVE_PREVIEW, variables: { input: { reason: null, client_request_id: REQUEST_ID, ...input } } },
  result: { data: { myLeavePreview: preview && { __typename: 'MyLeavePreview', ...preview } } },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

const renderForm = (mocks: MockedResponse[] = [], onSubmit = vi.fn().mockResolvedValue(true)) => {
  renderWithProviders(<ApplyLeaveForm types={TYPES} backdateDays={3} onCancel={vi.fn()} onSubmit={onSubmit} />, { mocks });
  return onSubmit;
};

const pick = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const chooseType = (id: string) => fireEvent.change(screen.getByTestId('apply-leave-type'), { target: { value: id } });

beforeEach(() => {
  vi.spyOn(crypto, 'randomUUID').mockReturnValue(REQUEST_ID);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ApplyLeaveForm', () => {
  it('lets leave start no earlier than the backdating limit allows', () => {
    renderForm();
    const earliest = new Date();
    earliest.setDate(earliest.getDate() - 3);
    expect(screen.getByLabelText('First day')).toHaveAttribute('data-min', earliest.toDateString());
  });

  it('asks for a type and valid dates, and refuses a last day before the first', async () => {
    const onSubmit = renderForm();
    fireEvent.click(screen.getByTestId('apply-leave-submit'));
    expect(await screen.findByText('Choose a leave type')).toBeInTheDocument();
    expect(screen.getAllByText('Choose a valid date')).toHaveLength(2);

    chooseType('lt-cl');
    pick('First day', '2026-12-10');
    pick('Last day', '2026-12-08');
    fireEvent.click(screen.getByTestId('apply-leave-submit'));
    expect(await screen.findByText('The last day cannot be before the first day')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses a request longer than one request may cover', async () => {
    const onSubmit = renderForm();
    chooseType('lt-cl');
    pick('First day', '2026-01-01');
    pick('Last day', '2026-06-30');
    fireEvent.click(screen.getByTestId('apply-leave-submit'));
    expect(await screen.findByText('One request can cover at most 92 days')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('offers a half day only on a one-day request of a type that allows it', () => {
    renderForm();
    chooseType('lt-cl');
    pick('First day', '2026-12-10');
    pick('Last day', '2026-12-11');
    expect(screen.queryByTestId('apply-leave-half-day')).not.toBeInTheDocument();
    pick('Last day', '2026-12-10');
    expect(screen.getByTestId('apply-leave-half-day')).toBeInTheDocument();
    chooseType('lt-lwp');
    expect(screen.queryByTestId('apply-leave-half-day')).not.toBeInTheDocument();
    expect(screen.getByText('Unpaid leave: payroll deducts these days from your salary.')).toBeInTheDocument();
  });

  it('shows the cost from the server once valid, warning when it overdraws the balance', async () => {
    const input = { leave_type_id: 'lt-cl', start_date: '2026-12-10', end_date: '2026-12-14', half_day: null };
    renderForm([previewMock(input, { days: 3, available: 2, available_after: -1 })]);
    chooseType('lt-cl');
    pick('First day', '2026-12-10');
    pick('Last day', '2026-12-14');
    const preview = await screen.findByTestId('leave-preview');
    expect(preview).toHaveTextContent('Working days: 3');
    expect(preview).toHaveTextContent('Available now: 2');
    expect(preview).toHaveTextContent('Available after: -1');
    expect(preview).toHaveTextContent('That is more than you have available.');
  });

  it('says unpaid leave has no balance', async () => {
    const input = { leave_type_id: 'lt-lwp', start_date: '2026-12-10', end_date: '2026-12-10', half_day: null };
    renderForm([previewMock(input, { days: 1, available: null, available_after: null })]);
    chooseType('lt-lwp');
    pick('First day', '2026-12-10');
    pick('Last day', '2026-12-10');
    expect(await screen.findByTestId('leave-preview')).toHaveTextContent('Working days: 1');
    expect(screen.getByTestId('leave-preview')).toHaveTextContent('Unpaid leave has no balance. Payroll deducts these days.');
  });

  it('shows the server’s reason when it cannot price the request', async () => {
    const input = { leave_type_id: 'lt-cl', start_date: '2026-12-10', end_date: '2026-12-10', half_day: null };
    renderForm([
      {
        request: { query: MY_LEAVE_PREVIEW, variables: { input: { reason: null, client_request_id: REQUEST_ID, ...input } } },
        result: { errors: [{ message: 'That day is a holiday' }] },
      },
    ]);
    chooseType('lt-cl');
    pick('First day', '2026-12-10');
    pick('Last day', '2026-12-10');
    expect(await screen.findByText('That day is a holiday')).toBeInTheDocument();
  });

  it('says it could not price the request when the server has no answer', async () => {
    const input = { leave_type_id: 'lt-cl', start_date: '2026-12-10', end_date: '2026-12-11', half_day: null };
    renderForm([previewMock(input, null)]);
    chooseType('lt-cl');
    pick('First day', '2026-12-10');
    pick('Last day', '2026-12-11');
    expect(await screen.findByText('Could not work out what this costs.')).toBeInTheDocument();
  });

  it('sends one LeaveRequestInput with this opening’s request id, half day included', async () => {
    const input = { leave_type_id: 'lt-cl', start_date: '2026-12-10', end_date: '2026-12-10', half_day: 'SECOND_HALF' };
    const onSubmit = renderForm([previewMock(input, { days: 0.5, available: 8, available_after: 7.5 })]);
    chooseType('lt-cl');
    pick('First day', '2026-12-10');
    pick('Last day', '2026-12-10');
    fireEvent.change(screen.getByTestId('apply-leave-half-day'), { target: { value: 'SECOND_HALF' } });
    fireEvent.change(screen.getByTestId('apply-leave-reason'), { target: { value: '  School event  ' } });
    expect(await screen.findByText('Working days: 0.5')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('apply-leave-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({
      leave_type_id: 'lt-cl',
      start_date: '2026-12-10',
      end_date: '2026-12-10',
      half_day: 'SECOND_HALF',
      reason: 'School event',
      client_request_id: REQUEST_ID,
    });
  });

  it('drops the half day when the dates stop being one day', async () => {
    const onSubmit = renderForm();
    chooseType('lt-cl');
    pick('First day', '2026-12-10');
    pick('Last day', '2026-12-10');
    fireEvent.change(screen.getByTestId('apply-leave-half-day'), { target: { value: 'FIRST_HALF' } });
    pick('Last day', '2026-12-11');
    fireEvent.click(screen.getByTestId('apply-leave-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ end_date: '2026-12-11', half_day: null, reason: null });
  });

  it('treats an unreadable date as no date', async () => {
    renderForm();
    chooseType('lt-cl');
    pick('First day', 'not-a-date');
    fireEvent.click(screen.getByTestId('apply-leave-submit'));
    expect(await screen.findAllByText('Choose a valid date')).toHaveLength(2);
  });
});
