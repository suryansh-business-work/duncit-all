import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { notifySuccess } from '@duncit/dialogs';
import CareerSettingsTab from '../../src/pages/website/careers/career-settings/CareerSettingsTab';
import { renderWithProviders } from '../testkit';
import { en, label } from '../en';
import {
  careerSettingsFailureMock,
  careerSettingsMock,
  updateCareerSettingsMock,
  type Variables,
} from '../mocks/careers.mock';

vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifySuccess: vi.fn(),
}));

const field = (name: string) => screen.getByLabelText(label(`websiteApp.careers.settings.${name}`));
const save = () => fireEvent.click(screen.getByRole('button', { name: en('shell.common.save') }));
const loaded = () => screen.findByDisplayValue('hr@duncit.com');

beforeEach(() => {
  vi.mocked(notifySuccess).mockClear();
});

describe('CareerSettingsTab', () => {
  it('shows the saved HR contact and rules, and saves a change', async () => {
    const seen: Variables[] = [];
    renderWithProviders(<CareerSettingsTab />, { mocks: [careerSettingsMock(), updateCareerSettingsMock(seen)] });

    await loaded();
    expect(field('hrName')).toHaveValue('Priya');
    expect(field('expiryDays')).toHaveValue(30);
    fireEvent.change(field('expiryDays'), { target: { value: '45' } });
    fireEvent.change(field('countryCode'), { target: { value: 'ae' } });
    fireEvent.click(screen.getByRole('switch', { name: en('websiteApp.careers.settings.requireResume') }));
    save();

    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(en('websiteApp.careers.settings.saved')));
    expect(seen).toEqual([
      {
        input: {
          hr_email: 'hr@duncit.com',
          hr_name: 'Priya',
          hr_phone: '+919876543210',
          country_code: 'AE',
          default_expiry_days: 45,
          show_closed_jobs: false,
          show_applicant_count: false,
          require_phone: false,
          require_resume: true,
          notify_hr_on_application: true,
        },
      },
    ]);
  });

  it('refuses a missing HR email and saves nothing', async () => {
    const seen: Variables[] = [];
    renderWithProviders(<CareerSettingsTab />, { mocks: [careerSettingsMock(), updateCareerSettingsMock(seen)] });

    await loaded();
    fireEvent.change(field('hrEmail'), { target: { value: '' } });
    save();

    expect(
      await screen.findByText(en('websiteApp.careers.errors.required', { field: en('websiteApp.careers.settings.hrEmail') })),
    ).toBeInTheDocument();
    expect(seen).toHaveLength(0);
  });

  it('keeps the form and says why the server refused', async () => {
    renderWithProviders(<CareerSettingsTab />, {
      mocks: [careerSettingsMock(), updateCareerSettingsMock([], 'Not allowed')],
    });

    await loaded();
    save();

    expect(await screen.findByText('Not allowed')).toBeInTheDocument();
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('reports settings that could not be read, with no form to edit', async () => {
    renderWithProviders(<CareerSettingsTab />, { mocks: [careerSettingsFailureMock('Settings unavailable')] });

    expect(await screen.findByText('Settings unavailable')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: en('shell.common.save') })).not.toBeInTheDocument();
  });
});
