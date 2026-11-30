import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../../../../__tests__/testkit';
import { periodInput } from '../period';
import { ChatExportForm, blankExport, chatExportSchema } from '.';

const t = ((key: string) => key) as unknown as Parameters<typeof chatExportSchema>[0];
const problems = (values: Partial<ReturnType<typeof blankExport>>) => {
  const result = chatExportSchema(t).safeParse({ ...blankExport(), ...values });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
};
const day = (text: string) => new Date(`${text}T00:00:00`);

describe('the period', () => {
  it('asks for both days of a custom one, in order, and for neither otherwise', () => {
    expect(problems({ period: 'TODAY' })).toEqual([]);
    expect(problems({ period: 'CUSTOM' })).toEqual(['from:marketing.chats.dateRequired', 'to:marketing.chats.dateRequired']);
    expect(problems({ period: 'CUSTOM', from: day('2026-11-03'), to: day('2026-11-02') })).toEqual(['to:marketing.chats.dateOrder']);
    expect(problems({ period: 'CUSTOM', from: day('2026-11-03'), to: day('2026-11-03') })).toEqual([]);
    expect(problems({ period: 'CUSTOM', from: day('2026-11-03'), to: new Date(Number.NaN) })).not.toEqual([]);
  });

  it('is sent as the server takes it: days only for a custom one', () => {
    expect(periodInput({ period: 'ALL', from: day('2026-11-03'), to: null })).toEqual({ period: 'ALL' });
    expect(periodInput({ period: 'CUSTOM', from: day('2026-11-03'), to: day('2026-11-05') })).toEqual({ period: 'CUSTOM', from: '2026-11-03', to: '2026-11-05' });
  });
});

describe('ChatExportForm', () => {
  const renderForm = (serverError: string | null = null) => {
    const props = { busy: false, serverError, onSubmit: vi.fn(async () => undefined), onCancel: vi.fn() };
    renderWithProviders(<ChatExportForm {...props} />);
    return props;
  };

  it('asks for the days of a custom period before it exports, and takes another kind of file', async () => {
    const { onSubmit } = renderForm();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'File' }));
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Transcript (TXT)' }));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Period' }));
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Pick dates' }));
    expect(await screen.findByRole('group', { name: 'From' })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('chat-export-submit'));
    expect(await screen.findAllByText('Pick a date.')).toHaveLength(2);
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Period' }));
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Yesterday' }));
    fireEvent.click(screen.getByTestId('chat-export-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ period: 'YESTERDAY', format: 'TXT' }), expect.anything()));
  });

  it('shows the server’s refusal and cancels', () => {
    const { onCancel } = renderForm('Nothing to export');
    expect(screen.getByText('Nothing to export')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
  });
});
