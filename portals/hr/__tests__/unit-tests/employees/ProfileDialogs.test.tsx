import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { dayKeyOf, type HrSettingsRecord } from '@duncit/utils';
import ProfileDialogs from '../../../src/pages/employees/profile/ProfileDialogs';
import type { ProfileDialog } from '../../../src/pages/employees/profile/ProfileHeader';
import type { ProfileActions } from '../../../src/pages/employees/profile/useProfileActions';
import type { HrProfile } from '../../../src/lib/employee-queries';
import { renderWithProviders } from '../../testkit';
import { employeeRecord, profileRecord, settingsRecord } from '../../mocks';

vi.mock('../../../src/pages/employees/profile/dialogs/personal-form', async () => ({ PersonalForm: (await import('./dialog-stub')).stubForm('personal') }));
vi.mock('../../../src/pages/employees/profile/dialogs/job-change-form', async () => ({ JobChangeForm: (await import('./dialog-stub')).stubForm('job') }));
vi.mock('../../../src/pages/employees/profile/dialogs/pay-form', async () => ({ PayForm: (await import('./dialog-stub')).stubForm('pay') }));
vi.mock('../../../src/pages/employees/profile/dialogs/bank-form', async () => ({ BankForm: (await import('./dialog-stub')).stubForm('bank') }));
vi.mock('../../../src/pages/employees/profile/dialogs/exit-form', async () => ({ ExitForm: (await import('./dialog-stub')).stubForm('exit') }));
vi.mock('../../../src/pages/employees/profile/dialogs/rehire-form', async () => ({ RehireForm: (await import('./dialog-stub')).stubForm('rehire') }));

const DIALOGS: ProfileDialog[] = ['personal', 'job', 'pay', 'bank', 'exit', 'rehire'];
const TITLES: Record<ProfileDialog, string> = { personal: 'Edit personal details', job: 'Change job', pay: 'Revise pay', bank: 'Edit bank details', exit: 'Record exit', rehire: 'Rehire' };

function actionsResolving(saved: boolean): ProfileActions {
  const action = () => vi.fn().mockResolvedValue(saved);
  return { updatePersonal: action(), changeJob: action(), addPay: action(), removePay: action(), updateBank: action(), scheduleExit: action(), cancelExit: action(), rehire: action(), restoreAccess: action() };
}

/** The profile page's part: which dialog is open, and closing it. */
function Host({ profile, settings, actions }: Readonly<{ profile: HrProfile; settings: HrSettingsRecord | null; actions: ProfileActions }>) {
  const [open, setOpen] = useState<ProfileDialog | null>(null);
  return (
    <>
      {DIALOGS.map((dialog) => (
        <button key={dialog} onClick={() => setOpen(dialog)}>
          open {dialog}
        </button>
      ))}
      <ProfileDialogs open={open} profile={profile} settings={settings} actions={actions} onClose={() => setOpen(null)} />
    </>
  );
}

const props = (name: string) => JSON.parse(screen.getByTestId(`${name}-props`).textContent ?? '{}') as Record<string, unknown>;

describe('ProfileDialogs', () => {
  const ACTION: Record<ProfileDialog, keyof ProfileActions> = { personal: 'updatePersonal', job: 'changeJob', pay: 'addPay', bank: 'updateBank', exit: 'scheduleExit', rehire: 'rehire' };

  it.each(DIALOGS)('sends the %s form to its action and closes once it saved', async (dialog) => {
    const actions = actionsResolving(true);
    renderWithProviders(<Host profile={profileRecord()} settings={settingsRecord()} actions={actions} />);
    fireEvent.click(screen.getByRole('button', { name: `open ${dialog}` }));
    expect(await screen.findByRole('dialog', { name: TITLES[dialog] })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: `save ${dialog}` }));
    expect(actions[ACTION[dialog]]).toHaveBeenCalledWith({ from: dialog });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('keeps the dialog open when the save did not land, and closes it on cancel', async () => {
    const actions = actionsResolving(false);
    renderWithProviders(<Host profile={profileRecord()} settings={settingsRecord()} actions={actions} />);
    fireEvent.click(screen.getByRole('button', { name: 'open bank' }));
    fireEvent.click(await screen.findByRole('button', { name: 'save bank' }));
    await waitFor(() => expect(actions.updateBank).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('dialog', { name: 'Edit bank details' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'cancel bank' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('suggests a last working day the notice period after today', async () => {
    renderWithProviders(<Host profile={profileRecord({ employee: employeeRecord({ job: { ...employeeRecord().job, notice_period_days: 45 } }) })} settings={null} actions={actionsResolving(true)} />);
    fireEvent.click(screen.getByRole('button', { name: 'open exit' }));
    await screen.findByTestId('exit-props');
    const expected = new Date();
    expected.setDate(expected.getDate() + 45);
    expect(props('exit')).toEqual({ dateOfJoining: '2026-01-05', suggestedLastDay: dayKeyOf(expected) });
  });

  it('revises pay in the settings currency and template, or in rupees with no template when settings are missing', async () => {
    const template = [{ label: 'Basic', type: 'EARNING' as const, calc: 'FIXED' as const, value: 20000, target_linked: false }];
    const { unmount } = renderWithProviders(<Host profile={profileRecord()} settings={settingsRecord({ default_currency: 'USD', salary_template: template })} actions={actionsResolving(true)} />);
    fireEvent.click(screen.getByRole('button', { name: 'open pay' }));
    await screen.findByTestId('pay-props');
    expect(props('pay')).toMatchObject({ currency: 'USD', template: [{ label: 'Basic', value: 20000 }] });
    unmount();
    renderWithProviders(<Host profile={profileRecord()} settings={null} actions={actionsResolving(true)} />);
    fireEvent.click(screen.getByRole('button', { name: 'open pay' }));
    await screen.findByTestId('pay-props');
    expect(props('pay')).toMatchObject({ currency: 'INR', template: [] });
  });

  it('rehires after the recorded last working day, or with none when no exit is on file', async () => {
    const exit = { exit_type: 'RESIGNATION' as const, resignation_date: null, last_working_day: '2026-06-30', reason: null, eligible_for_rehire: true, recorded_by: { user_id: 'u', name: 'Asha' }, recorded_at: '2026-06-01T00:00:00Z' };
    const { unmount } = renderWithProviders(<Host profile={profileRecord({ employee: employeeRecord({ status: 'EXITED', exit }) })} settings={null} actions={actionsResolving(true)} />);
    fireEvent.click(screen.getByRole('button', { name: 'open rehire' }));
    await screen.findByTestId('rehire-props');
    expect(props('rehire')).toMatchObject({ employeeId: 'e1', lastWorkingDay: '2026-06-30', settings: null });
    unmount();
    renderWithProviders(<Host profile={profileRecord()} settings={null} actions={actionsResolving(true)} />);
    fireEvent.click(screen.getByRole('button', { name: 'open rehire' }));
    await screen.findByTestId('rehire-props');
    expect(props('rehire')).toMatchObject({ lastWorkingDay: null });
  });
});
