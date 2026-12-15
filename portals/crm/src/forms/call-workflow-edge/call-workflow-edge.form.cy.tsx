import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CALL_WORKFLOW_LIMITS } from '@duncit/forms/schemas';
import CallWorkflowEdgeForm from './call-workflow-edge.form';

describe('CallWorkflowEdgeForm', () => {
  it('fills the stored condition and sends every change as typed', async () => {
    const onChange = vi.fn();
    render(<CallWorkflowEdgeForm condition="They say yes" onChange={onChange} />);
    const field = screen.getByLabelText(/^Condition/);
    expect(field).toHaveValue('They say yes');
    fireEvent.change(field, { target: { value: ' They say no ' } });
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith(' They say no '));
  });

  it('refuses a condition over the limit', async () => {
    render(<CallWorkflowEdgeForm condition="" onChange={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/^Condition/), { target: { value: 'c'.repeat(CALL_WORKFLOW_LIMITS.condition + 1) } });
    expect(await screen.findByText(`Keep the condition under ${CALL_WORKFLOW_LIMITS.condition} characters`)).toBeInTheDocument();
  });

  it('shows the problem the save found, and the hint when there is none', async () => {
    const { rerender } = render(<CallWorkflowEdgeForm condition="" onChange={vi.fn()} />);
    expect(screen.getByText('When to take this arrow, in plain words')).toBeInTheDocument();
    rerender(<CallWorkflowEdgeForm condition="" issue="Say when to take this one" onChange={vi.fn()} />);
    expect(await screen.findByText('Say when to take this one')).toBeInTheDocument();
  });

  it('never submits on Enter', () => {
    render(<CallWorkflowEdgeForm condition="" onChange={vi.fn()} />);
    const event = new Event('submit', { bubbles: true, cancelable: true });
    screen.getByTestId('call-workflow-edge-form').dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });
});
