import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { en, renderWithProviders } from '../../../__tests__/testkit';
import NotetakerScheduleForm from './notetaker-schedule.form';

const open = (initial = {}, aboutLabel?: string) => {
  const onSubmit = vi.fn();
  const onClose = vi.fn();
  renderWithProviders(<NotetakerScheduleForm open initial={initial} aboutLabel={aboutLabel} onClose={onClose} onSubmit={onSubmit} />);
  return { onSubmit, onClose };
};
const field = (key: string) => screen.getByLabelText(new RegExp(en(key)));
const send = () => userEvent.click(screen.getByRole('button', { name: en('notetaker.schedule.submit') }));

describe('NotetakerScheduleForm', () => {
  it('asks for a title, a Meet link and the consent box before sending', async () => {
    const { onSubmit } = open();
    await send();
    expect(await screen.findByText(en('notetaker.validation.required'))).toBeInTheDocument();
    expect(screen.getByText(en('notetaker.validation.meetUrl'))).toBeInTheDocument();
    expect(screen.getByText(en('notetaker.validation.consent'))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses a link that is not a Google Meet', async () => {
    const user = userEvent.setup();
    const { onSubmit } = open({ title: 'Sync' });
    await user.type(field('notetaker.schedule.meetUrl'), 'https://zoom.us/j/123');
    await user.click(screen.getByRole('checkbox'));
    await send();
    expect(await screen.findByText(en('notetaker.validation.meetUrl'))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('sends a meeting to join now with the language chosen', async () => {
    const user = userEvent.setup();
    const { onSubmit } = open({ when: 'now' }, 'Cafe Aroma');
    expect(screen.getByText(en('notetaker.schedule.about', { vars: { label: 'Cafe Aroma' } }))).toBeInTheDocument();
    expect(screen.queryByLabelText(new RegExp(en('notetaker.schedule.at')))).not.toBeInTheDocument();
    await user.type(field('notetaker.schedule.titleLabel'), 'Standup');
    await user.type(field('notetaker.schedule.meetUrl'), 'https://meet.google.com/abc-defg-hij');
    await user.click(screen.getByRole('combobox', { name: en('notetaker.schedule.language') }));
    await user.click(screen.getByRole('option', { name: en('notetaker.language.hi') }));
    await user.click(screen.getByRole('checkbox', { name: en('notetaker.schedule.consent') }));
    await send();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ title: 'Standup', meeting_url: 'https://meet.google.com/abc-defg-hij', when: 'now', language: 'hi', consent_confirmed: true });
  });

  it('asks for a time when sent for later, and offers Join on its own', async () => {
    const user = userEvent.setup();
    const { onSubmit } = open({ title: 'Review', meeting_url: 'https://meet.google.com/abc-defg-hij' });
    await user.click(screen.getByRole('radio', { name: en('notetaker.schedule.later') }));
    expect(screen.getByRole('switch', { name: en('notetaker.schedule.autoJoin') })).toBeChecked();
    await user.click(screen.getByRole('checkbox'));
    await send();
    expect(await screen.findByText(en('notetaker.validation.when'))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('sends a meeting for a future time', async () => {
    const user = userEvent.setup();
    const later = new Date(Date.now() + 86_400_000);
    const first = open({ when: 'later', title: 'Review', meeting_url: 'https://meet.google.com/abc-defg-hij', scheduled_at: later, auto_join: false });
    await user.click(screen.getByRole('checkbox'));
    await send();
    await waitFor(() => expect(first.onSubmit).toHaveBeenCalledTimes(1));
    expect(first.onSubmit.mock.calls[0][0]).toMatchObject({ when: 'later', scheduled_at: later, auto_join: false });
  });

  it('refuses a time already past', async () => {
    const user = userEvent.setup();
    const { onSubmit } = open({ when: 'later', title: 'Review', meeting_url: 'https://meet.google.com/abc-defg-hij', scheduled_at: new Date(Date.now() - 60_000) });
    await user.click(screen.getByRole('checkbox'));
    await send();
    expect(await screen.findByText(en('notetaker.validation.future'))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('tells the person what the consent box means', () => {
    open();
    expect(screen.getByRole('checkbox', { name: en('notetaker.schedule.consent') })).toHaveAccessibleDescription(en('notetaker.schedule.consentHint'));
  });

  it('closes on Cancel', async () => {
    const { onClose } = open();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
  });
});
