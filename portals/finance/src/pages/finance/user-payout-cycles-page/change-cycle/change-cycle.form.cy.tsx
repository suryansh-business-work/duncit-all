import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../../../../../__tests__/testkit';
import { notifySuccess } from '../../../../../__tests__/unit-tests/mocks/dialogs';
import { makeCycleRow, setCycleMock } from '../../../../../__tests__/mocks/user-payout-cycles.mock';
import { ChangeCycleForm, startValues } from './index';

const mount = (row: ReturnType<typeof makeCycleRow> | null, mocks: Parameters<typeof renderWithProviders>[1] = {}) => {
  const onClose = vi.fn();
  const onSaved = vi.fn();
  renderWithProviders(<ChangeCycleForm row={row} onClose={onClose} onSaved={onSaved} />, mocks);
  return { onClose, onSaved };
};
const mode = () => screen.getByRole('combobox', { name: 'Paid' });
const reason = () => screen.getByTestId('change-cycle-reason');
const save = () => fireEvent.click(screen.getByTestId('change-cycle-save'));

beforeEach(() => vi.mocked(notifySuccess).mockClear());

describe('ChangeCycleForm', () => {
  it('stays closed with nobody to change', () => {
    mount(null);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it("opens on the person's own cycle, or on Duncit's default named with its cycle", () => {
    mount(makeCycleRow({ payout_mode_choice: 'MONTH_END' }));
    expect(mode()).toHaveTextContent('At month end');
    expect(startValues(makeCycleRow())).toEqual({ mode: 'DEFAULT', reason: '' });
  });

  it('names the person by email when they have no name', () => {
    mount(makeCycleRow({ name: '', email: 'venue@duncit.com' }));
    expect(screen.getByText("Sets when venue@duncit.com's withdrawal requests fall due. Finance still approves each one.")).toBeInTheDocument();
  });

  it('refuses a missing or blank reason and sends nothing', async () => {
    const { onSaved } = mount(makeCycleRow());
    save();
    expect(await screen.findByText('Say why the payout cycle is being changed')).toBeInTheDocument();
    fireEvent.change(reason(), { target: { value: '    ' } });
    save();
    expect(await screen.findByText('Say why the payout cycle is being changed')).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('caps the reason at 300 characters and counts as you type', () => {
    mount(makeCycleRow());
    expect(reason()).toHaveAttribute('maxlength', '300');
    fireEvent.change(reason(), { target: { value: 'Asked by the host' } });
    expect(screen.getByText('17/300')).toBeInTheDocument();
  });

  it("sends the person back to Duncit's default with null and the trimmed reason", async () => {
    const { onSaved } = mount(makeCycleRow({ payout_mode_choice: 'IMMEDIATE' }), {
      mocks: [setCycleMock({ user_id: 'u1', mode: null, reason: 'Back to the standard cycle' })],
    });
    fireEvent.mouseDown(mode());
    fireEvent.click(await screen.findByTestId('change-cycle-DEFAULT'));
    fireEvent.change(reason(), { target: { value: ' Back to the standard cycle ' } });
    save();
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(notifySuccess).toHaveBeenCalledWith('Payout cycle saved');
  });

  it("keeps the dialog open and shows the server's refusal", async () => {
    const { onSaved } = mount(makeCycleRow(), {
      mocks: [setCycleMock({ user_id: 'u1', mode: 'WEEKLY', reason: 'Weekly please' }, 'You can only change people in your city')],
    });
    fireEvent.mouseDown(mode());
    fireEvent.click(await screen.findByTestId('change-cycle-WEEKLY'));
    fireEvent.change(reason(), { target: { value: 'Weekly please' } });
    save();
    expect(await screen.findByTestId('change-cycle-error')).toHaveTextContent('You can only change people in your city');
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('cannot be dismissed while the change is saving', async () => {
    const { onClose, onSaved } = mount(makeCycleRow(), {
      mocks: [{ ...setCycleMock({ user_id: 'u1', mode: null, reason: 'Standard cycle' }), delay: 300 }],
    });
    fireEvent.change(reason(), { target: { value: 'Standard cycle' } });
    save();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled());
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  });

  it('closes from Cancel', () => {
    const { onClose } = mount(makeCycleRow());
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
