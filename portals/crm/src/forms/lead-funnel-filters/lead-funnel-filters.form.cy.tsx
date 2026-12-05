import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { EMPTY_FUNNEL_FILTERS, LeadFunnelFiltersForm } from '.';

interface StubProps {
  label: string;
  value: Date | null;
  onChange: (value: Date | null) => void;
  slotProps: { textField: { helperText: string } };
}

// The picker's own section typing is MUI's to test; the stub hands the form a
// Date, an invalid Date (half-typed) or null, and shows the field's message.
vi.mock('@mui/x-date-pickers/DatePicker', () => ({
  DatePicker: ({ label, value, onChange, slotProps }: StubProps) => (
    <label>
      {label}
      <input
        value={value && !Number.isNaN(value.getTime()) ? value.toISOString() : ''}
        onChange={(e) => onChange(e.target.value ? new Date(e.target.value) : null)}
      />
      <span>{slotProps.textField.helperText}</span>
    </label>
  ),
}));

const setup = (value = EMPTY_FUNNEL_FILTERS, priorities?: string[]) => {
  const onApply = vi.fn();
  render(
    <LeadFunnelFiltersForm
      value={value}
      leadSources={['Instagram', 'Referral']}
      assignees={[{ id: 'u-asha', label: 'Asha' }]}
      priorities={priorities}
      onApply={onApply}
    />,
  );
  return onApply;
};

describe('LeadFunnelFiltersForm', () => {
  it('applies the filters with the city trimmed', async () => {
    const onApply = setup();
    fireEvent.change(screen.getByLabelText('Created from'), { target: { value: '2026-11-01T00:00:00' } });
    fireEvent.change(screen.getByTestId('funnel-filter-source'), { target: { value: 'Referral' } });
    fireEvent.change(screen.getByTestId('funnel-filter-city'), { target: { value: '  Lucknow  ' } });
    fireEvent.click(screen.getByTestId('funnel-filters-apply'));

    await waitFor(() => expect(onApply).toHaveBeenCalledTimes(1));
    expect(onApply).toHaveBeenCalledWith({
      from: new Date('2026-11-01T00:00:00'),
      to: null,
      lead_source: 'Referral',
      city: 'Lucknow',
      assigned_user_id: '',
      priority: '',
    });
  });

  it('offers no priority filter on the funnel', () => {
    setup();
    expect(screen.queryByTestId('funnel-filter-priority')).not.toBeInTheDocument();
  });

  it('offers the priorities it is given on the dashboard, any priority first, and applies the one picked', async () => {
    const onApply = setup(EMPTY_FUNNEL_FILTERS, ['Low', 'Medium', 'High']);
    expect(screen.getByRole('combobox', { name: 'Priority' })).toHaveTextContent('Any priority');
    fireEvent.change(screen.getByTestId('funnel-filter-priority'), { target: { value: 'High' } });
    fireEvent.click(screen.getByTestId('funnel-filters-apply'));

    await waitFor(() => expect(onApply).toHaveBeenCalledTimes(1));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ priority: 'High' }));
  });

  it('refuses a window that ends before it starts, and says why under the end date', async () => {
    const onApply = setup();
    fireEvent.change(screen.getByLabelText('Created from'), { target: { value: '2026-11-30T00:00:00' } });
    fireEvent.change(screen.getByLabelText('Created to'), { target: { value: '2026-11-01T00:00:00' } });
    fireEvent.click(screen.getByTestId('funnel-filters-apply'));

    expect(await screen.findByText('The start date must be on or before the end date.')).toBeInTheDocument();
    expect(onApply).not.toHaveBeenCalled();
  });

  it('refuses a half-typed date', async () => {
    const onApply = setup();
    fireEvent.change(screen.getByLabelText('Created to'), { target: { value: '30/11/20' } });
    fireEvent.click(screen.getByTestId('funnel-filters-apply'));

    expect(await screen.findByText('Enter a full date, or clear the field.')).toBeInTheDocument();
    expect(onApply).not.toHaveBeenCalled();
  });

  it('starts from the applied filters and clears them all at once, without waiting for Apply', () => {
    const onApply = setup({ ...EMPTY_FUNNEL_FILTERS, lead_source: 'Instagram', city: 'Pune', assigned_user_id: 'u-asha' });
    expect(screen.getByTestId('funnel-filter-city')).toHaveValue('Pune');
    expect(screen.getByRole('combobox', { name: 'Assigned to' })).toHaveTextContent('Asha');

    fireEvent.click(screen.getByTestId('funnel-filters-clear'));
    expect(onApply).toHaveBeenCalledWith(EMPTY_FUNNEL_FILTERS);
    expect(screen.getByTestId('funnel-filter-city')).toHaveValue('');
    expect(screen.getByRole('combobox', { name: 'Assigned to' })).toHaveTextContent('Anyone');
    expect(screen.getByRole('combobox', { name: 'Lead source' })).toHaveTextContent('Any source');
  });
});
