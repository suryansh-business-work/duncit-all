import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import OpeningHoursCard from '../src/opening-hours/OpeningHoursCard';
import { renderScripted, type ScriptedAnswer, type SentOperation } from './scripted';

vi.mock('@mui/x-date-pickers/TimePicker', async () => ({ TimePicker: (await import('./picker-stub')).PickerStub }));

const SETTINGS = { operating_hours: { open: '09:00', close: '22:00' }, weekly_off_days: [1] };
const SAVED = { updateVenueSettings: { __typename: 'Venue', id: 'v1', settings: null } };

const mount = (settings: typeof SETTINGS | null = SETTINGS, answer: ScriptedAnswer = SAVED) => {
  const sent: SentOperation[] = [];
  const onSaved = vi.fn().mockResolvedValue(undefined);
  const card = (next: typeof SETTINGS | null) => <OpeningHoursCard venueId="v1" settings={next} onSaved={onSaved} />;
  const view = renderScripted(card(settings), { UpdateVenueSettings: answer }, sent);
  return { sent, onSaved, show: (next: typeof SETTINGS) => view.rerenderWith(card(next)) };
};
const day = (n: number) => screen.getByTestId(`opening-hours-off-${n}`);
const save = () => screen.getByTestId('opening-hours-save');
const pick = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('OpeningHoursCard', () => {
  it('says the hours back in one sentence and keeps Save off until something changes', () => {
    mount();
    expect(screen.getByTestId('opening-hours-summary')).toHaveTextContent(/^Open .*9:00.* to .*\. Closed on Monday\.$/);
    expect(day(1)).toHaveAttribute('aria-pressed', 'true');
    expect(day(2)).toHaveAttribute('aria-pressed', 'false');
    expect(save()).toBeDisabled();
  });

  it('starts a venue with nothing stored on the default hours, open every day', () => {
    mount(null);
    expect(screen.getByTestId('opening-hours-summary')).toHaveTextContent(/^Open every day/);
  });

  it('saves the picked times and closed days, and re-reads the venue', async () => {
    const { sent, onSaved } = mount();
    pick('Opens at', '2026-01-05T07:05');
    fireEvent.click(day(1));
    fireEvent.click(day(0));
    fireEvent.click(save());
    expect(await screen.findByTestId('opening-hours-saved')).toHaveTextContent('Saved.');
    expect(sent.at(-1)?.variables).toEqual({
      venue_doc_id: 'v1',
      input: { operating_hours: { open: '07:05', close: '22:00' }, weekly_off_days: [0] },
    });
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('refuses closing before opening, and drops the sentence until it is right', async () => {
    const { sent } = mount();
    pick('Closes at', '2026-01-05T07:05');
    expect(screen.queryByTestId('opening-hours-summary')).toBeNull();
    fireEvent.click(save());
    expect(await screen.findByText('Closing time must be after opening time')).toBeInTheDocument();
    expect(sent).toHaveLength(0);
  });

  it('shows the server’s reason, keeps the change and does not re-read', async () => {
    const { onSaved } = mount(SETTINGS, new Error('Not your venue'));
    fireEvent.click(day(3));
    fireEvent.click(save());
    expect(await screen.findByTestId('opening-hours-error')).toHaveTextContent('Not your venue');
    expect(day(3)).toHaveAttribute('aria-pressed', 'true');
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('keeps an unsaved change through a refresh of the same hours, and takes new ones', async () => {
    const { show } = mount();
    fireEvent.click(day(3));
    show({ ...SETTINGS });
    expect(day(3)).toHaveAttribute('aria-pressed', 'true');
    show({ ...SETTINGS, weekly_off_days: [5] });
    await waitFor(() => expect(day(5)).toHaveAttribute('aria-pressed', 'true'));
    expect(day(3)).toHaveAttribute('aria-pressed', 'false');
  });
});
