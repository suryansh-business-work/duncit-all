import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import AccountDetailsCard from '../AccountDetailsCard';
import AccountInfoRow from '../AccountInfoRow';
import CompletionMeter from '../CompletionMeter';
import LanguageRow from '../LanguageRow';
import SettingsGroup from '../SettingsGroup';
import SettingsRow from '../SettingsRow';
import SettingsSheetRow from '../SettingsSheetRow';

const h = vi.hoisted(() => ({
  enabled: true,
  locales: [] as { code: string; label: string }[],
}));

vi.mock('@duncit/app-settings', async () => ({
  ...(await vi.importActual<typeof import('@duncit/app-settings')>('@duncit/app-settings')),
  useTranslation: () => ({ t: (key: string) => key, locale: 'en', locales: h.locales }),
}));
vi.mock('../../../hooks/useFeatureFlag', () => ({ useFeatureFlag: () => h.enabled }));
vi.mock('../../../utils/dateFormat', () => ({
  useDateFormat: () => ({ formatDate: (value: string) => `on ${value}` }),
}));
vi.mock('../LanguageSection', () => ({ default: () => <div>language choices</div> }));

beforeEach(() => {
  h.enabled = true;
  h.locales = [
    { code: 'en', label: 'English' },
    { code: 'hi', label: 'Hindi' },
  ];
});

describe('SettingsGroup and SettingsRow', () => {
  it('titles a group, and leaves the heading out when there is no title', () => {
    render(
      <>
        <SettingsGroup title="Account">one</SettingsGroup>
        <SettingsGroup>two</SettingsGroup>
      </>,
    );
    expect(screen.getAllByRole('heading')).toHaveLength(1);
    expect(screen.getByText('two')).toBeInTheDocument();
  });

  it('is a link, a button or plain, by what it was given', () => {
    const onClick = vi.fn();
    render(
      <MemoryRouter>
        <SettingsRow testId="a" icon={<i />} title="Link" to="/account/privacy" />
        <SettingsRow testId="b" icon={<i />} title="Out" tone="danger" onClick={onClick} />
        <SettingsRow testId="c" icon={<i />} title="Plain" subtitle="Words" />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link')).toHaveAttribute('href', '/account/privacy');
    fireEvent.click(screen.getByRole('button', { name: 'Out' }));
    expect(onClick).toHaveBeenCalled();
    expect(screen.getByTestId('c').tagName).toBe('DIV');
  });
});

describe('SettingsSheetRow', () => {
  it('shows its value, opens its setting and closes it again', async () => {
    render(
      <SettingsSheetRow testId="s" icon={<i />} title="Name" value="Riya">
        the setting
      </SettingsSheetRow>,
    );
    expect(screen.getByText('Riya')).toBeInTheDocument();
    expect(screen.queryByText('the setting')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('s'));
    expect(screen.getByText('the setting')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('s-sheet-close'));
    await waitFor(() => expect(screen.queryByText('the setting')).not.toBeInTheDocument());
  });
});

describe('LanguageRow', () => {
  it('shows the current language and opens the choices', () => {
    render(<LanguageRow />);
    expect(screen.getByText('English')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('settings-language'));
    expect(screen.getByText('language choices')).toBeInTheDocument();
  });

  it.each([
    ['the flag is off', false, 2],
    ['there is only one language', true, 1],
  ])('is hidden when %s', (_why, enabled, count) => {
    h.enabled = enabled;
    h.locales = h.locales.slice(0, count);
    render(<LanguageRow />);
    expect(screen.queryByTestId('settings-language')).not.toBeInTheDocument();
  });
});

describe('a verified detail and a complete profile', () => {
  it('marks the value as verified and opens the editor', () => {
    const onClick = vi.fn();
    render(<AccountInfoRow icon={<i />} label="Email" value="a@b.co" verified onClick={onClick} />);
    expect(screen.getByTitle('mweb.account.verified')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('account-info-row-Email'));
    expect(onClick).toHaveBeenCalled();
  });

  it('offers Finish only while something is missing', () => {
    const onFinish = vi.fn();
    const { rerender } = render(<CompletionMeter profile={{}} onFinish={onFinish} />);
    fireEvent.click(screen.getByTestId('profile-completion-finish'));
    expect(onFinish).toHaveBeenCalled();
    const keys = ['first_name', 'last_name', 'bio', 'dob', 'city', 'state', 'country', 'phone_number', 'whatsapp_number', 'profile_photo'];
    rerender(<CompletionMeter profile={Object.fromEntries(keys.map((k) => [k, 'x']))} onFinish={onFinish} />);
    expect(screen.queryByTestId('profile-completion-finish')).not.toBeInTheDocument();
  });
});

describe('AccountDetailsCard', () => {
  const details = (me: object) => {
    const onEdit = vi.fn();
    render(<AccountDetailsCard me={me} onEdit={onEdit} />);
    return onEdit;
  };

  it('shows each detail and opens the editor from it', () => {
    const onEdit = details({
      email: 'a@b.co',
      is_email_verified: true,
      phone_number: '9999999999',
      phone_extension: '+91',
      city: 'Pune',
      dob: '1990-01-01',
    });
    expect(screen.getByText('+91 9999999999')).toBeInTheDocument();
    expect(screen.getByText('on 1990-01-01')).toBeInTheDocument();
    expect(screen.getByTitle('mweb.account.verified')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('account-info-row-mweb.common.location'));
    expect(onEdit).toHaveBeenCalled();
  });

  it('dashes what is missing and trims a number without an extension', () => {
    details({ phone_number: '9999999999' });
    expect(screen.getByText('9999999999')).toBeInTheDocument();
    expect(screen.getAllByText('—')).toHaveLength(3);
    expect(screen.queryByTitle('mweb.account.verified')).not.toBeInTheDocument();
  });
});
