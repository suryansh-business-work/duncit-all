/** The short-list pick on its own: an empty choice only where "none" is a real answer. */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import PickForm from './pick.form';

const options = [
  { value: '', label: 'No table' },
  { value: 't-1', label: 'T1' },
];

const mount = (allowNone: boolean, initial = '', body?: string) => {
  const onSubmit = vi.fn(async () => undefined);
  const onCancel = vi.fn();
  render(
    <PickForm body={body} label="Table" options={options} initial={initial} allowNone={allowNone} requiredMessage="Pick one" submitLabel="Move" testId="pick" onSubmit={onSubmit} onCancel={onCancel} />,
  );
  return { onSubmit, onCancel };
};

describe('PickForm', () => {
  it('needs a choice when none is not an answer, then hands it on', async () => {
    const { onSubmit } = mount(false, '', 'Pick the table');
    expect(screen.getByText('Pick the table')).toBeTruthy();
    fireEvent.click(screen.getByTestId('pick-submit'));
    expect(await screen.findByText('Pick one')).toBeTruthy();
    fireEvent.mouseDown(screen.getByLabelText('Table'));
    fireEvent.click(within(await screen.findByRole('listbox')).getByText('T1'));
    fireEvent.click(screen.getByTestId('pick-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({ value: 't-1' }, expect.anything());
  });

  it('takes none as a real answer when it is one, and Cancel leaves', async () => {
    const { onSubmit, onCancel } = mount(true);
    expect(screen.queryByText('Pick the table')).toBeNull();
    fireEvent.click(screen.getByTestId('pick-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({ value: '' }, expect.anything());
    fireEvent.click(screen.getByTestId('pick-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
