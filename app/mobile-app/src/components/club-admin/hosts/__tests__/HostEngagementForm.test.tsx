import type { ComponentProps } from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { HOST_ENGAGEMENT_NOTE_MAX } from '@duncit/forms/schemas';

import { renderWithProviders } from '@/utils/test-utils';
import { HostEngagementForm } from '../HostEngagementForm';

/** The key, then the vars — so each assertion names what is shown. */
jest.mock('@/hooks/useTranslation', () => {
  const t = (key: string, opts?: { vars?: Record<string, string | number> }) =>
    [key, ...Object.values(opts?.vars ?? {})].join(':');
  return { useTranslation: () => ({ t }) };
});
jest.mock('@/hooks/useDateFormat', () => ({
  useDateFormat: () => ({
    formatDate: (value: string) => `date(${value})`,
    formatDateTime: (value: string) => `datetime(${value})`,
  }),
}));

const statuses = [
  { key: 'NEW', label: 'New', is_active: true },
  { key: 'OLD', label: 'Old', is_active: false },
  { key: 'CONTACTED', label: 'Contacted', is_active: true },
];

const mount = (props: Partial<ComponentProps<typeof HostEngagementForm>> = {}) => {
  const onSubmit = jest.fn().mockResolvedValue(undefined);
  const onSaved = jest.fn();
  renderWithProviders(
    <HostEngagementForm
      statuses={statuses}
      value={{ status_key: 'NEW', note: '' }}
      onSubmit={onSubmit}
      onSaved={onSaved}
      {...props}
    />,
  );
  return { onSubmit: (props.onSubmit as jest.Mock | undefined) ?? onSubmit, onSaved };
};

describe('HostEngagementForm', () => {
  it('offers only the active statuses and holds Save until something changes', () => {
    mount();
    expect(screen.getByTestId('club-host-engagement-status-NEW')).toBeOnTheScreen();
    expect(screen.getByTestId('club-host-engagement-status-CONTACTED')).toBeOnTheScreen();
    expect(screen.queryByTestId('club-host-engagement-status-OLD')).toBeNull();
    expect(screen.getByTestId('club-host-engagement-save')).toBeDisabled();
    expect(screen.queryByTestId('club-host-engagement-updated')).toBeNull();
  });

  it('still shows a switched-off status the host is filed under, marked as no longer offered', () => {
    mount({ value: { status_key: 'OLD', note: '' } });
    expect(screen.getByTestId('club-host-engagement-status-OLD')).toHaveTextContent(
      'clubAdmin.hosts.retiredStatus:Old',
    );
  });

  it('says when the status was last updated', () => {
    mount({ updatedAt: '2031-05-01T10:00:00.000Z' });
    expect(screen.getByTestId('club-host-engagement-updated')).toHaveTextContent(
      'clubAdmin.hosts.lastUpdated:datetime(2031-05-01T10:00:00.000Z)',
    );
  });

  it('saves the picked status with the trimmed note, then reports the save', async () => {
    const { onSubmit, onSaved } = mount();
    fireEvent.press(screen.getByTestId('club-host-engagement-status-CONTACTED'));
    fireEvent.changeText(screen.getByTestId('field-note'), '  Busy with exams  ');
    fireEvent.press(screen.getByTestId('club-host-engagement-save'));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({ status_key: 'CONTACTED', note: 'Busy with exams' });
    expect(screen.queryByTestId('club-host-engagement-error')).toBeNull();
  });

  it('requires a status before it saves', async () => {
    const { onSubmit } = mount({ value: { status_key: '', note: '' } });
    fireEvent.changeText(screen.getByTestId('field-note'), 'Called twice');
    fireEvent.press(screen.getByTestId('club-host-engagement-save'));
    expect(await screen.findByTestId('club-host-engagement-status-error')).toHaveTextContent(
      'clubAdmin.hosts.statusRequired',
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses a note past the server limit', async () => {
    const { onSubmit } = mount();
    fireEvent.changeText(
      screen.getByTestId('field-note'),
      'a'.repeat(HOST_ENGAGEMENT_NOTE_MAX + 1),
    );
    fireEvent.press(screen.getByTestId('club-host-engagement-save'));
    expect(await screen.findByText('clubAdmin.hosts.noteTooLong')).toBeOnTheScreen();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows the server’s refusal and does not report a save', async () => {
    const onSubmit = jest.fn().mockRejectedValue(new Error('This status is no longer offered.'));
    const { onSaved } = mount({ onSubmit });
    fireEvent.press(screen.getByTestId('club-host-engagement-status-CONTACTED'));
    fireEvent.press(screen.getByTestId('club-host-engagement-save'));
    expect(await screen.findByTestId('club-host-engagement-error')).toHaveTextContent(
      'This status is no longer offered.',
    );
    expect(onSaved).not.toHaveBeenCalled();
  });
});
