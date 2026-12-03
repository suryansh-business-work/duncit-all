import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { fallbackT } from '../../../i18n/fallback';
import { NO_OWN_OPTION_CAP, OwnEntryForm, type OwnEntryProps } from '.';

const mount = (over: Partial<OwnEntryProps> = {}) => {
  const onAdd = vi.fn();
  render(
    <OwnEntryForm groupLabel="Facilities" maxLength={12} taken={new Set(['wi-fi'])} initial="" onAdd={onAdd} testId="own" {...over} />,
  );
  return onAdd;
};

const open = () => fireEvent.click(screen.getByTestId('own'));
const type = (value: string) => fireEvent.change(screen.getByTestId('field-entry'), { target: { value } });
const add = () => fireEvent.click(screen.getByTestId('own-form-check'));

describe('OwnEntryForm', () => {
  it('starts as a “+” button named after its list', () => {
    mount();
    expect(screen.getByTestId('own')).toHaveAccessibleName(fallbackT('partners.registerVenuePage.addOwnEntryTo', { vars: { group: 'Facilities' } }));
    expect(screen.queryByTestId('own-form')).toBeNull();
  });

  it('opens a focused input that carries the search text and the length rule', async () => {
    mount({ initial: 'Rooftop' });
    open();
    expect(screen.getByTestId('field-entry')).toHaveValue('Rooftop');
    await waitFor(() => expect(screen.getByTestId('field-entry')).toHaveFocus());
    expect(screen.getByTestId('entry-hint')).toHaveTextContent(fallbackT('partners.registerVenuePage.ownEntryHint', { vars: { max: 12 } }));
  });

  it('shows no length rule while the server has set no cap', () => {
    mount({ maxLength: NO_OWN_OPTION_CAP });
    open();
    expect(screen.queryByText(fallbackT('partners.registerVenuePage.ownEntryHint', { vars: { max: NO_OWN_OPTION_CAP } }))).toBeNull();
  });

  it('asks for a name before adding', async () => {
    const onAdd = mount();
    open();
    type('   ');
    add();
    expect(await screen.findByTestId('entry-error')).toHaveTextContent(fallbackT('partners.registerVenuePage.ownEntryRequired'));
    expect(onAdd).not.toHaveBeenCalled();
  });

  it('refuses a name longer than the server allows', async () => {
    const onAdd = mount();
    open();
    type('A very long entry');
    add();
    expect(await screen.findByTestId('entry-error')).toHaveTextContent(fallbackT('partners.registerVenuePage.ownEntryTooLong', { vars: { max: 12 } }));
    expect(onAdd).not.toHaveBeenCalled();
  });

  it('refuses an entry already on the list, whatever its case', async () => {
    const onAdd = mount();
    open();
    type(' WI-FI ');
    add();
    expect(await screen.findByTestId('entry-error')).toHaveTextContent(fallbackT('partners.registerVenuePage.ownEntryDuplicate'));
    expect(onAdd).not.toHaveBeenCalled();
  });

  it('adds the trimmed entry and closes', async () => {
    const onAdd = mount();
    open();
    type('  Green room ');
    add();
    await waitFor(() => expect(onAdd).toHaveBeenCalledWith('Green room'));
    expect(screen.getByTestId('own')).toBeInTheDocument();
    expect(screen.queryByTestId('own-form')).toBeNull();
  });

  it('closes on Cancel without adding anything', () => {
    const onAdd = mount();
    open();
    type('Stage');
    fireEvent.click(screen.getByTestId('own-form-close'));
    expect(screen.getByTestId('own')).toBeInTheDocument();
    expect(onAdd).not.toHaveBeenCalled();
  });
});
