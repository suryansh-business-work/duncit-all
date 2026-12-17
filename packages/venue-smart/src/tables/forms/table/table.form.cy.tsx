import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import TableForm from './table.form';

const mount = (table: Parameters<typeof TableForm>[0]['table'] = null) => {
  const onSubmit = vi.fn(async () => undefined);
  const onCancel = vi.fn();
  render(<TableForm table={table} error="" onSubmit={onSubmit} onCancel={onCancel} />);
  return { onSubmit, onCancel };
};

const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('TableForm', () => {
  it('refuses an empty name and seats with the app words, and sends nothing', async () => {
    const { onSubmit } = mount();
    fireEvent.click(screen.getByTestId('table-form-submit'));
    expect(await screen.findByText('Name the table')).toBeInTheDocument();
    expect(screen.getByText('Enter the number of seats')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses a name with symbols and a seat count out of range', async () => {
    const { onSubmit } = mount();
    type(/Table name/, 'T1!');
    type(/Seats/, '0');
    fireEvent.click(screen.getByTestId('table-form-submit'));
    expect(await screen.findByText('Use letters, numbers, spaces, - or _')).toBeInTheDocument();
    expect(screen.getByText(/Enter 1 to \d+ seats/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('sends the typed values, trimmed later by the input builder', async () => {
    const { onSubmit } = mount();
    type(/Table name/, 'Window 2');
    type(/Seats/, '4');
    type(/Area/, 'Window side');
    type(/Floor/, 'Ground');
    fireEvent.click(screen.getByTestId('table-form-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({ label: 'Window 2', seats: '4', area: 'Window side', floor: 'Ground' }, expect.anything());
  });

  it('opens on the table being edited, shows the refusal it is given, and Cancel leaves', () => {
    const onSubmit = vi.fn(async () => undefined);
    const onCancel = vi.fn();
    render(
      <TableForm
        table={{ id: 't-1', label: 'T1', seats: 2, area: 'Patio', floor: '' }}
        error="A table called T1 exists"
        onSubmit={onSubmit}
        onCancel={onCancel}
      />,
    );
    expect(screen.getByLabelText(/Table name/)).toHaveValue('T1');
    expect(screen.getByLabelText(/Seats/)).toHaveValue('2');
    expect(screen.getByLabelText(/Area/)).toHaveValue('Patio');
    expect(screen.getByTestId('table-form-error')).toHaveTextContent('A table called T1 exists');
    fireEvent.click(screen.getByTestId('table-form-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
