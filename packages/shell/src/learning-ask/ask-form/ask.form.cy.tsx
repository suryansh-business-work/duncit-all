import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AskForm from './ask.form';
import { LEARNING_ASK_MAX, blankQuestion } from './ask.types';

const setup = (props: { busy?: boolean; autoFocus?: boolean } = {}) => {
  const onSubmit = vi.fn();
  render(<AskForm onSubmit={onSubmit} busy={props.busy ?? false} autoFocus={props.autoFocus} />);
  const box = screen.getByRole('textbox', { name: 'Ask a question' });
  return { onSubmit, box, user: userEvent.setup() };
};

describe('the question box', () => {
  it('starts empty and says how to send', () => {
    const { box } = setup();
    expect(blankQuestion()).toEqual({ question: '' });
    expect(box).toHaveValue('');
    expect(box).toHaveAttribute('placeholder', 'For example: how do I call a lead?');
    expect(screen.getByText('Enter to send, Shift+Enter for a new line')).toBeInTheDocument();
  });

  it('sends the question, trimmed, on Enter and empties the box so the next one can be written', async () => {
    const { onSubmit, box, user } = setup();
    await user.type(box, '  How do I call a lead?  {Enter}');
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledWith('How do I call a lead?'));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(box).toHaveValue(''));
  });

  it('sends on the Send button too', async () => {
    const { onSubmit, box, user } = setup();
    await user.type(box, 'What is a stage?');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledWith('What is a stage?'));
  });

  it('takes a question in Hindi', async () => {
    const { onSubmit, box } = setup();
    fireEvent.change(box, { target: { value: 'लीड को कॉल कैसे करें?' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledWith('लीड को कॉल कैसे करें?'));
  });

  it('makes a new line on Shift+Enter and sends nothing', async () => {
    const { onSubmit, box, user } = setup();
    await user.type(box, 'first line');
    await user.keyboard('{Shift>}{Enter}{/Shift}');
    await user.type(box, 'second line');
    expect(box).toHaveValue('first line\nsecond line');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('does not send on the Enter that ends an input-method composition', async () => {
    const { onSubmit, box, user } = setup();
    await user.type(box, 'namaste');
    fireEvent.keyDown(box, { key: 'Enter', isComposing: true });
    expect(onSubmit).not.toHaveBeenCalled();
    expect(box).toHaveValue('namaste');
  });

  it('keeps what is written while a question is being answered, and sends nothing more', async () => {
    const { onSubmit, box, user } = setup({ busy: true });
    await user.type(box, 'Next question{Enter}');
    expect(onSubmit).not.toHaveBeenCalled();
    expect(box).toHaveValue('Next question');
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
  });

  it('asks for a question first when the box is empty or only spaces', async () => {
    const { onSubmit, box, user } = setup();
    await user.type(box, '{Enter}');
    expect(await screen.findByText('Write a question first.')).toBeInTheDocument();
    await user.type(box, '   {Enter}');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('names the minimum when the question is too short and keeps the text to finish', async () => {
    const { onSubmit, box, user } = setup();
    await user.type(box, 'hi{Enter}');
    expect(await screen.findByText('The question must be at least 3 characters.')).toBeInTheDocument();
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expect(box).toHaveValue('hi');
    expect(onSubmit).not.toHaveBeenCalled();
    await user.type(box, ' there{Enter}');
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledWith('hi there'));
  });

  it('names the limit when the question is too long, and keeps the text so it can be shortened', async () => {
    const { onSubmit, box } = setup();
    fireEvent.change(box, { target: { value: 'a'.repeat(LEARNING_ASK_MAX + 1) } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(await screen.findByText(`The question can be at most ${LEARNING_ASK_MAX} characters.`)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('puts the cursor in the box when asked to, and not otherwise', () => {
    const first = setup({ autoFocus: true });
    expect(first.box).toHaveFocus();
  });

  it('leaves the focus alone by default', () => {
    const { box } = setup();
    expect(box).not.toHaveFocus();
  });
});
