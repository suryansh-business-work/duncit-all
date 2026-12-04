import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { weekdayLabels } from '@duncit/slots';
import { fallbackT } from '../../../i18n/fallback';
import { VENUE_ID, settingsMock } from '../../venue-setup-shared/__tests__/fixtures';
import type { OpeningHoursSource } from './opening-hours.types';
import { OpeningHoursForm } from '.';

vi.mock('@mui/x-date-pickers/TimePicker', async () => ({
  TimePicker: (await import('../../venue-setup-shared/__tests__/picker-stub')).PickerStub,
}));

const SAVED: OpeningHoursSource = { operating_hours: { open: '10:00', close: '22:00' }, weekly_off_days: [3, 1] };

const mount = (mocks: MockedResponse[] = [], settings: OpeningHoursSource | null = SAVED) => {
  const onSaved = vi.fn().mockResolvedValue(undefined);
  render(
    <MockedProvider mocks={mocks}>
      <OpeningHoursForm venueId={VENUE_ID} settings={settings} onSaved={onSaved} />
    </MockedProvider>,
  );
  return onSaved;
};

const setTime = (name: 'open' | 'close', text: string) =>
  fireEvent.change(screen.getByTestId(`opening-hours-${name}`), { target: { value: text } });
const shownTime = (name: 'open' | 'close') => (screen.getByTestId(`opening-hours-${name}`) as HTMLInputElement).value.slice(-5);
const submit = () => fireEvent.click(screen.getByTestId('opening-hours-save'));

describe('OpeningHoursForm', () => {
  it('shows the saved window and marks the weekly off days, each named in full', () => {
    mount();
    expect(shownTime('open')).toBe('10:00');
    expect(shownTime('close')).toBe('22:00');
    const days = weekdayLabels(fallbackT);
    expect(screen.getByTestId('opening-hours-off-1')).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('opening-hours-off-0')).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByTestId('opening-hours-off-0')).toHaveAccessibleName(days.full[0]);
    expect(screen.getByTestId('opening-hours-off-0')).toHaveTextContent(days.short[0]);
    expect(screen.getByTestId('opening-hours-save')).toBeDisabled();
  });

  it('starts from the server’s own window when the venue has none saved', () => {
    mount([], null);
    expect(shownTime('open')).toBe('09:00');
    expect(shownTime('close')).toBe('23:00');
  });

  it('refuses a closing time that is not after the opening time', async () => {
    const sent: unknown[] = [];
    mount([settingsMock(sent)]);
    setTime('close', '09:30');
    submit();
    expect(await screen.findByText(fallbackT('partners.venueSetup.closeAfterOpen'))).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('asks for a time when the box is cleared or holds no real time', async () => {
    mount();
    setTime('open', '');
    setTime('close', 'soon');
    submit();
    await waitFor(() => expect(screen.getAllByText(fallbackT('partners.venueSetup.timeRequired'))).toHaveLength(2));
  });

  it('saves the window and the off days in day order, then re-reads the venue', async () => {
    const sent: unknown[] = [];
    const onSaved = mount([settingsMock(sent)]);
    setTime('open', '08:15');
    fireEvent.click(screen.getByTestId('opening-hours-off-0'));
    fireEvent.click(screen.getByTestId('opening-hours-off-1'));
    expect(screen.getByTestId('opening-hours-off-1')).toHaveAttribute('aria-checked', 'false');
    submit();
    expect(await screen.findByTestId('opening-hours-saved')).toHaveTextContent(fallbackT('partners.venueSetup.saved'));
    expect(sent).toEqual([{ venue_doc_id: VENUE_ID, operating_hours: { open: '08:15', close: '22:00' }, weekly_off_days: [0, 3] }]);
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('opening-hours-save')).toBeDisabled();
  });

  it('shows the server’s reason when it refuses, and does not re-read', async () => {
    const onSaved = mount([settingsMock([], 'Venue not found')]);
    fireEvent.click(screen.getByTestId('opening-hours-off-6'));
    submit();
    expect(await screen.findByTestId('opening-hours-error')).toHaveTextContent('Venue not found');
    expect(onSaved).not.toHaveBeenCalled();
  });
});
