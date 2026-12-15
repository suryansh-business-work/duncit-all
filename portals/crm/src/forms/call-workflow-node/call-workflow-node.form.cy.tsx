import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { CALL_WORKFLOW_LIMITS } from '@duncit/forms/schemas';
import CallWorkflowNodeForm from './call-workflow-node.form';
import type { CallWorkflowNodeFormProps } from './call-workflow-node.types';

const setup = (props: Partial<CallWorkflowNodeFormProps> = {}) => {
  const onChange = vi.fn();
  render(<CallWorkflowNodeForm type="say" settings={{}} onChange={onChange} {...props} />);
  return { onChange };
};

const pick = (label: string, option: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: new RegExp(label) }));
  fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: option }));
};

const lastSettings = (onChange: ReturnType<typeof vi.fn>) => onChange.mock.calls.at(-1)?.[0];

describe('CallWorkflowNodeForm', () => {
  it('sends every change on a say step as the settings it keeps', async () => {
    const { onChange } = setup({ settings: { text: 'Hello' } });
    expect(screen.getByLabelText(/What the AI says/)).toHaveValue('Hello');
    fireEvent.change(screen.getByLabelText(/What the AI says/), { target: { value: 'Greet the owner' } });
    fireEvent.change(screen.getByLabelText(/^Label/), { target: { value: 'Hi' } });
    await waitFor(() => expect(lastSettings(onChange)).toEqual({ text: 'Greet the owner', label: 'Hi' }));
  });

  it('asks for the line a say step needs, and refuses one over the limit', async () => {
    setup({ settings: { text: 'x' } });
    const text = screen.getByLabelText(/What the AI says/);
    fireEvent.change(text, { target: { value: '' } });
    expect(await screen.findByText('A say step needs the line or goal for the AI')).toBeInTheDocument();
    fireEvent.change(text, { target: { value: 'a'.repeat(CALL_WORKFLOW_LIMITS.text + 1) } });
    expect(await screen.findByText(`Keep the text under ${CALL_WORKFLOW_LIMITS.text} characters`)).toBeInTheDocument();
  });

  it('labels the text by step type and leaves it optional on an end step', () => {
    setup({ type: 'end', settings: {} });
    expect(screen.getByLabelText(/Closing line/)).not.toBeRequired();
  });

  it('shows no text field on a start step, only the label', () => {
    setup({ type: 'start', settings: { label: 'Begin' } });
    expect(screen.queryByLabelText(/What the AI says/)).toBeNull();
    expect(screen.getByLabelText(/^Label/)).toHaveValue('Begin');
  });

  it('picks the source a data step reads', async () => {
    const { onChange } = setup({ type: 'data', settings: {} });
    pick('Data source', 'Previous calls');
    await waitFor(() => expect(lastSettings(onChange)).toEqual({ source: 'previous_calls' }));
  });

  it('asks for a stage when the action sets one', async () => {
    const { onChange } = setup({ type: 'action', settings: { action: 'set_lead_stage', stage: 'Won' } });
    expect(screen.queryByLabelText(/^Note/)).toBeNull();
    const stage = screen.getByLabelText(/^Stage/);
    fireEvent.change(stage, { target: { value: '' } });
    expect(await screen.findByText('Pick the stage this action moves the lead to')).toBeInTheDocument();
    fireEvent.change(stage, { target: { value: 'Meeting set' } });
    await waitFor(() => expect(lastSettings(onChange)).toEqual({ action: 'set_lead_stage', stage: 'Meeting set' }));
  });

  it('takes a note and callback hours on a callback, and clears the hours to the default', async () => {
    const { onChange } = setup({ type: 'action', settings: { action: 'schedule_callback' } });
    const hours = screen.getByLabelText(/Callback in \(hours\)/);
    expect(hours).toHaveAttribute('placeholder', '24');
    fireEvent.change(screen.getByLabelText(/^Note/), { target: { value: 'Call back' } });
    fireEvent.change(hours, { target: { value: '48' } });
    await waitFor(() => expect(lastSettings(onChange)).toEqual({ action: 'schedule_callback', note: 'Call back', callback_in_hours: 48 }));
    fireEvent.change(hours, { target: { value: String(CALL_WORKFLOW_LIMITS.callbackHours + 1) } });
    expect(await screen.findByText(`Enter whole hours from 1 to ${CALL_WORKFLOW_LIMITS.callbackHours}`)).toBeInTheDocument();
    fireEvent.change(hours, { target: { value: '' } });
    await waitFor(() => expect(lastSettings(onChange)).toEqual({ action: 'schedule_callback', note: 'Call back' }));
    expect(screen.getByText(/Used when the person gives no time/)).toBeInTheDocument();
  });

  it('switches the fields when another action is picked', async () => {
    const { onChange } = setup({ type: 'action', settings: { action: 'schedule_callback' } });
    pick('Action', 'Add a note');
    expect(screen.queryByLabelText(/Callback in \(hours\)/)).toBeNull();
    fireEvent.change(screen.getByLabelText(/^Note/), { target: { value: 'Liked it' } });
    await waitFor(() => expect(lastSettings(onChange)).toEqual({ action: 'add_note', note: 'Liked it' }));
  });

  it('shows the problems the save found on the fields they name, and ignores the rest', async () => {
    setup({
      type: 'ask',
      settings: { text: 'Free?' },
      issues: [
        { field: 'text', message: 'Server says no' },
        { field: null, message: 'Whole step' },
        { field: 'position', message: 'Not a field' },
      ],
    });
    expect(await screen.findByText('Server says no')).toBeInTheDocument();
    expect(screen.queryByText('Whole step')).toBeNull();
    expect(screen.queryByText('Not a field')).toBeNull();
  });

  it('never submits on Enter', () => {
    setup();
    const form = screen.getByTestId('call-workflow-node-form');
    const event = new Event('submit', { bubbles: true, cancelable: true });
    form.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });
});
