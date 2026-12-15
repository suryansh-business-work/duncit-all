import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CALL_WORKFLOW_LIMITS, callWorkflowDetailsDefaults } from '@duncit/forms/schemas';
import CallWorkflowDetailsForm from './call-workflow-details.form';
import type { CallWorkflowDetailsFormProps } from './call-workflow-details.types';

const setup = (props: Partial<CallWorkflowDetailsFormProps> = {}) => {
  const onSubmit = vi.fn();
  render(<CallWorkflowDetailsForm defaultValues={callWorkflowDetailsDefaults} onSubmit={onSubmit} {...props} />);
  return { onSubmit, save: screen.getByRole('button', { name: 'Save workflow' }) };
};

describe('CallWorkflowDetailsForm', () => {
  it('asks for a name and entry conditions before it saves', async () => {
    const { onSubmit, save } = setup();
    fireEvent.click(save);
    expect(await screen.findByText('Give the workflow a name')).toBeInTheDocument();
    expect(screen.getByText('Say when the AI should pick this workflow')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses a name one over the limit and takes one at the limit', async () => {
    const { onSubmit, save } = setup({ defaultValues: { ...callWorkflowDetailsDefaults, entry_conditions: 'Venue owners' } });
    const name = screen.getByLabelText(/^Name/);
    fireEvent.change(name, { target: { value: 'n'.repeat(CALL_WORKFLOW_LIMITS.name + 1) } });
    fireEvent.click(save);
    expect(await screen.findByText(`Keep the name under ${CALL_WORKFLOW_LIMITS.name} characters`)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(name, { target: { value: 'n'.repeat(CALL_WORKFLOW_LIMITS.name) } });
    fireEvent.click(save);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });

  it('hands over the trimmed fields and the active switch', async () => {
    const { onSubmit, save } = setup();
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: ' Follow-up ' } });
    fireEvent.change(screen.getByLabelText(/^Entry conditions/), { target: { value: ' Venue owners ' } });
    fireEvent.change(screen.getByLabelText(/^Description/), { target: { value: 'Second call' } });
    fireEvent.click(screen.getByRole('switch', { name: 'Active' }));
    fireEvent.click(save);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ name: 'Follow-up', entry_conditions: 'Venue owners', description: 'Second call', is_active: !callWorkflowDetailsDefaults.is_active });
  });

  it('shows the problems the server named on its own fields only', async () => {
    setup({ fieldIssues: { name: 'Name taken', graph: 'Not mine' } });
    expect(await screen.findByText('Name taken')).toBeInTheDocument();
    expect(screen.queryByText('Not mine')).toBeNull();
  });
});
