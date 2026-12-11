import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { renderWithProviders } from '../../../../__tests__/testkit';
import { ManualTaskCloseForm, manualTaskCloseSchema } from '.';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });

describe('manualTaskCloseSchema', () => {
  it('takes a note up to 500 characters', () => {
    const schema = manualTaskCloseSchema(t);
    expect(schema.safeParse({ note: 'n'.repeat(500) }).success).toBe(true);
    expect(schema.safeParse({ note: 'n'.repeat(501) }).success).toBe(false);
  });
});

describe('ManualTaskCloseForm', () => {
  it('marks an open task done with the note', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<ManualTaskCloseForm status="OPEN" onSubmit={onSubmit} />);
    fireEvent.change(screen.getByTestId('manual-task-note'), { target: { value: 'Added with the June cover' } });
    fireEvent.click(screen.getByTestId('manual-task-done'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith('DONE', 'Added with the June cover'));
  });

  it('skips an open task, and refuses an overlong note', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<ManualTaskCloseForm status="OPEN" onSubmit={onSubmit} />);
    fireEvent.change(screen.getByTestId('manual-task-note'), { target: { value: 'n'.repeat(501) } });
    fireEvent.click(screen.getByTestId('manual-task-skip'));
    expect(await screen.findByText(t('marketing.socialTasks.tooLong', { vars: { max: 500 } }))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByTestId('manual-task-note'), { target: { value: '' } });
    fireEvent.click(screen.getByTestId('manual-task-skip'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith('SKIPPED', ''));
  });

  it('only reopens a closed task', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<ManualTaskCloseForm status="DONE" onSubmit={onSubmit} />);
    expect(screen.queryByTestId('manual-task-note')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('manual-task-reopen'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith('OPEN', ''));
  });
});
