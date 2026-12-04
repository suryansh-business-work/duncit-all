import { describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { EMPLOYEE_TARGET_LIMITS } from '@duncit/utils';
import { SubmitTargetForm } from '../../src/pages/targets/submit-target';
import { useSubmitTarget } from '../../src/pages/targets/detail/useSubmitTarget';
import { renderWithProviders } from '../testkit';
import { makeSubmission, makeTarget } from '../mocks';

vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
}));

/**
 * The report form opened on an earlier report that no longer fits today's
 * limits: the whole list is refused in words, next to the rows, and nothing is
 * sent.
 */
const achievement = (index: number) => ({ __typename: 'EmployeeTargetAchievement', title: `Win ${index}`, details: '' });
const renderForm = (achievements: ReturnType<typeof achievement>[]) => {
  const onSubmit = vi.fn();
  const target = makeTarget({ status: 'SUBMITTED', submission: makeSubmission({ achievements } as never) });
  renderWithProviders(<SubmitTargetForm target={target} onSubmit={onSubmit} />);
  return onSubmit;
};

describe('SubmitTargetForm — the achievements list as a whole', () => {
  it('asks for at least one achievement when the earlier report had none', async () => {
    const onSubmit = renderForm([]);
    expect(screen.queryByTestId('submit-target-achievement')).toBeNull();
    fireEvent.click(screen.getByTestId('submit-target-submit'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Add at least one achievement');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses more achievements than the limit and offers no way to add another', async () => {
    const max = EMPLOYEE_TARGET_LIMITS.achievementsMax;
    const onSubmit = renderForm(Array.from({ length: max + 1 }, (_, index) => achievement(index + 1)));
    expect(screen.getAllByTestId('submit-target-achievement')).toHaveLength(max + 1);
    expect(screen.getByTestId('submit-target-add')).toBeDisabled();
    fireEvent.click(screen.getByTestId('submit-target-submit'));
    const form = screen.getByTestId('submit-target-form');
    expect(await within(form).findByRole('alert')).toHaveTextContent(`Add at most ${max} achievements`);
    expect(onSubmit).not.toHaveBeenCalled();
    // Thirty-one form rows: about a second here, well past five on a shared CI runner under coverage.
  }, 20_000);
});

describe('useSubmitTarget before the month has loaded', () => {
  it('files nothing, tells nobody and asks for no reload', async () => {
    const reload = vi.fn();
    const wrapper = ({ children }: { children: ReactNode }) => <MockedProvider mocks={[]}>{children}</MockedProvider>;
    const { result } = renderHook(() => useSubmitTarget(undefined, reload), { wrapper });
    const values = { completion_percent: 50, achievements: [{ title: 'Win', details: '' }], updates: '' };
    await expect(result.current(values)).resolves.toBe(false);
    await waitFor(() => expect(reload).not.toHaveBeenCalled());
    expect(notifySuccess).not.toHaveBeenCalled();
    expect(notifyError).not.toHaveBeenCalled();
  });
});
