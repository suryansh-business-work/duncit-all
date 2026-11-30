import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { WA_FORM_LIMITS } from '@duncit/forms/schemas';
import WaAiWriteForm from './wa-ai-write.form';

const setup = (props: Partial<Parameters<typeof WaAiWriteForm>[0]> = {}) => {
  const onSubmit = vi.fn();
  render(<WaAiWriteForm busy={false} again={false} onSubmit={onSubmit} {...props} />);
  return { onSubmit, goal: screen.getByTestId('wa-ai-goal'), submit: screen.getByTestId('wa-ai-submit') };
};

describe('WaAiWriteForm', () => {
  it('asks what the message is for before it writes', async () => {
    const { onSubmit, goal, submit } = setup();
    fireEvent.change(goal, { target: { value: '   ' } });
    fireEvent.click(submit);
    expect(await screen.findByText('Say what the message is for.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses a goal one character over the limit and takes one at the limit', async () => {
    const { onSubmit, goal, submit } = setup();
    fireEvent.change(goal, { target: { value: 'g'.repeat(WA_FORM_LIMITS.goal + 1) } });
    fireEvent.click(submit);
    expect(await screen.findByText('This is too long.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(goal, { target: { value: 'g'.repeat(WA_FORM_LIMITS.goal) } });
    fireEvent.click(submit);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });

  it('hands over the trimmed goal, tone and language', async () => {
    const { onSubmit, goal, submit } = setup();
    fireEvent.change(goal, { target: { value: ' Invite to football ' } });
    fireEvent.change(screen.getByLabelText('Tone'), { target: { value: 'warm' } });
    fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'Hinglish' } });
    fireEvent.click(submit);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ goal: 'Invite to football', tone: 'warm', language: 'Hinglish' });
  });

  it('keeps its submit away from a form it is opened in, and offers another draft', async () => {
    const outer = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    const onSubmit = vi.fn();
    render(
      <div onSubmit={outer}>
        <WaAiWriteForm busy={false} again onSubmit={onSubmit} />
      </div>,
    );
    fireEvent.change(screen.getByTestId('wa-ai-goal'), { target: { value: 'Say hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Write again' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(outer).not.toHaveBeenCalled();
  });
});
