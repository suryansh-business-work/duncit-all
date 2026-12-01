import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { WaAiFilterForm, waAiFilterSchema } from '.';

const echo = ((key: string) => key) as Parameters<typeof waAiFilterSchema>[0];
const messages = (prompt: string) => {
  const result = waAiFilterSchema(echo).safeParse({ prompt });
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};
const box = () => screen.getByRole('textbox', { name: 'Who are you looking for?' });
const ask = () => screen.getByRole('button', { name: 'Ask AI' });

describe('waAiFilterSchema', () => {
  it('needs a sentence of at most 500 characters', () => {
    expect(messages('  ')).toEqual(['crmWa.form.promptRequired']);
    expect(messages('x'.repeat(501))).toEqual(['crmWa.form.tooLong']);
    expect(messages('x'.repeat(500))).toEqual([]);
  });
});

describe('WaAiFilterForm', () => {
  it('asks with the trimmed sentence', async () => {
    const onSubmit = vi.fn();
    render(<WaAiFilterForm busy={false} onSubmit={onSubmit} />);
    fireEvent.change(box(), { target: { value: ' Parents in Lucknow ' } });
    fireEvent.click(ask());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ prompt: 'Parents in Lucknow' });
  });

  it('says what is missing', async () => {
    const onSubmit = vi.fn();
    render(<WaAiFilterForm busy={false} onSubmit={onSubmit} />);
    fireEvent.click(ask());
    expect(await screen.findByText('Say who you are looking for.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('is locked while AI answers', () => {
    render(<WaAiFilterForm busy onSubmit={vi.fn()} />);
    expect(box()).toBeDisabled();
    expect(ask()).toBeDisabled();
  });
});
