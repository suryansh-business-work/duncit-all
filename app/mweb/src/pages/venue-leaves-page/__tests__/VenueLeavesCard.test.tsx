import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { formatDay } from '@duncit/app-settings';
import { logs } from '@duncit/logs';
import { fallbackT } from '../../../i18n/fallback';
import VenueLeavesCard from '../VenueLeavesCard';
import { VENUE_ID, settingsMock } from '../../venue-setup-shared/__tests__/fixtures';

vi.mock('@mui/x-date-pickers/DatePicker', async () => ({
  DatePicker: (await import('../../venue-setup-shared/__tests__/picker-stub')).PickerStub,
}));

const card = (holidays: string[], onSaved: () => Promise<unknown>) => (
  <VenueLeavesCard venueId={VENUE_ID} holidays={holidays} onSaved={onSaved} />
);

const mount = (holidays: string[], mocks: MockedResponse[] = [], onSaved = vi.fn().mockResolvedValue(undefined)) => {
  const view = render(<MockedProvider mocks={mocks}>{card(holidays, onSaved)}</MockedProvider>);
  return { ...view, onSaved, rerenderWith: (next: string[]) => view.rerender(<MockedProvider mocks={mocks}>{card(next, onSaved)}</MockedProvider>) };
};

const pick = (date: string) => {
  fireEvent.change(screen.getByTestId('date-field'), { target: { value: date } });
  fireEvent.click(screen.getByTestId('venue-leaves-add'));
};

describe('VenueLeavesCard', () => {
  it('says there are no leave dates yet, with Add and Save both off', () => {
    mount([]);
    expect(screen.getByTestId('venue-leaves-empty')).toHaveTextContent(fallbackT('partners.registerVenuePage.noLeaveDatesYet'));
    expect(screen.getByTestId('venue-leaves-add')).toBeDisabled();
    expect(screen.getByTestId('venue-leaves-save')).toBeDisabled();
  });

  it('lists the saved dates, each removable by its own named button', () => {
    mount(['2027-03-10', '2027-04-01']);
    expect(screen.getByTestId('venue-leaves-date-2027-03-10')).toHaveTextContent(formatDay('2027-03-10'));
    expect(screen.getByTestId('venue-leaves-remove-2027-04-01')).toHaveAccessibleName(
      fallbackT('partners.venueSetup.removeDate', { vars: { date: formatDay('2027-04-01') } }),
    );
  });

  it('asks for a date in one card and lists the saved dates in another', () => {
    mount(['2027-03-10']);
    const asking = screen.getByTestId('venue-leaves-add-card');
    expect(asking).toContainElement(screen.getByTestId('venue-leaves-add'));
    expect(asking).not.toContainElement(screen.getByTestId('venue-leaves-list'));
  });

  it('adds a picked date, clears the picker and turns Save on', () => {
    mount(['2027-03-10']);
    pick('2027-02-01');
    expect(screen.getByTestId('venue-leaves-date-2027-02-01')).toBeInTheDocument();
    expect(screen.getByTestId('date-field')).toHaveValue('');
    expect(screen.getByTestId('venue-leaves-add')).toBeDisabled();
    expect(screen.getByTestId('venue-leaves-save')).toBeEnabled();
  });

  it('ignores a date that is already on the list', () => {
    mount(['2027-03-10']);
    pick('2027-03-10');
    expect(screen.getAllByTestId(/^venue-leaves-date-/)).toHaveLength(1);
    expect(screen.getByTestId('venue-leaves-save')).toBeDisabled();
  });

  it('removes a date, and shows the empty state when the last one goes', () => {
    mount(['2027-03-10']);
    fireEvent.click(screen.getByTestId('venue-leaves-remove-2027-03-10'));
    expect(screen.queryByTestId('venue-leaves-list')).toBeNull();
    expect(screen.getByTestId('venue-leaves-empty')).toBeInTheDocument();
    expect(screen.getByTestId('venue-leaves-save')).toBeEnabled();
  });

  it('saves every date in one call, says so and re-reads the venue', async () => {
    const sent: unknown[] = [];
    const { onSaved } = mount(['2027-03-10'], [settingsMock(sent)]);
    pick('2027-05-20');
    fireEvent.click(screen.getByTestId('venue-leaves-save'));
    expect(await screen.findByTestId('venue-leaves-feedback')).toHaveTextContent(fallbackT('partners.venueSetup.leavesSaved'));
    expect(screen.getByTestId('venue-leaves-feedback')).toHaveAttribute('role', 'status');
    expect(sent).toEqual([{ venue_doc_id: VENUE_ID, holidays: expect.arrayContaining(['2027-03-10', '2027-05-20']) }]);
    expect(sent[0]).toMatchObject({ holidays: { length: 2 } });
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  });

  it('shows the server’s reason when it refuses, logs it, and keeps the unsaved list', async () => {
    const warn = vi.spyOn(logs.mWeb, 'warn').mockImplementation(() => undefined);
    const { onSaved } = mount([], [settingsMock([], 'Date is in the past')]);
    pick('2027-05-20');
    fireEvent.click(screen.getByTestId('venue-leaves-save'));
    const feedback = await screen.findByTestId('venue-leaves-feedback');
    expect(feedback).toHaveTextContent('Date is in the past');
    expect(feedback).toHaveAttribute('role', 'alert');
    expect(warn).toHaveBeenCalledWith('venueLeaves', 'save', expect.objectContaining({ venue_id: VENUE_ID }));
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByTestId('venue-leaves-date-2027-05-20')).toBeInTheDocument();
    warn.mockRestore();
  });

  it('falls back to “could not save” when the refusal carries no words', async () => {
    const warn = vi.spyOn(logs.mWeb, 'warn').mockImplementation(() => undefined);
    mount([], [settingsMock([], '')]);
    pick('2027-05-20');
    fireEvent.click(screen.getByTestId('venue-leaves-save'));
    expect(await screen.findByTestId('venue-leaves-feedback')).toHaveTextContent(fallbackT('partners.venueSetup.saveFailed'));
    warn.mockRestore();
  });

  it('shows the dates of a re-read venue (a holiday marked elsewhere)', () => {
    const { rerenderWith } = mount(['2027-03-10']);
    rerenderWith(['2027-03-10', '2027-06-15']);
    expect(screen.getByTestId('venue-leaves-date-2027-06-15')).toBeInTheDocument();
    expect(screen.getByTestId('venue-leaves-save')).toBeDisabled();
    rerenderWith([]);
    expect(screen.getByTestId('venue-leaves-empty')).toBeInTheDocument();
  });
});
