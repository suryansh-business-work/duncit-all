import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { WaRowRangeForm } from '.';

const renderForm = () => {
  const onSubmit = vi.fn();
  render(
    <>
      <WaRowRangeForm formId="rows" total={40} onSubmit={onSubmit} />
      <button type="submit" form="rows">
        go
      </button>
    </>,
  );
  const type = (name: 'from' | 'to', value: string) => fireEvent.change(screen.getByTestId(`wa-row-${name}`), { target: { value } });
  return { onSubmit, type, go: () => fireEvent.click(screen.getByRole('button', { name: 'go' })) };
};

describe('WaRowRangeForm', () => {
  it('hands over the two rows as numbers', async () => {
    const { onSubmit, type, go } = renderForm();
    type('from', ' 11 ');
    type('to', '40');
    go();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ from: 11, to: 40 }));
  });

  it.each([
    ['0', '5', 'Enter a row number, 1 or more'],
    ['2.5', '5', 'Enter a row number, 1 or more'],
    ['1', 'ten', 'Enter a row number, 1 or more'],
    ['41', '41', 'The last row of this view is 40'],
    ['1', '41', 'The last row of this view is 40'],
    ['9', '3', 'The last row cannot be before the first'],
  ])('refuses rows %s to %s', async (from, to, message) => {
    const { onSubmit, type, go } = renderForm();
    type('from', from);
    type('to', to);
    go();
    expect((await screen.findAllByText(message)).length).toBeGreaterThan(0);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
