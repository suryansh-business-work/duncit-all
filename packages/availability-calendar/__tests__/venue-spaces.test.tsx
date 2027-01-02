/** "Your spaces": the list, the drawer that adds or edits one, and the Type & Capacity page around them. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { PinnedActionProvider } from '@duncit/ui/pinned-action';
import { venueSpacesOf, type VenueSpaceSource, type VenueSpaceValues } from '@duncit/forms/schemas';
import VenueSpacesEditor, { type VenueSpacesEditorProps } from '../src/venue-spaces/VenueSpacesEditor';
import VenueTypeSpaces from '../src/venue-spaces/VenueTypeSpaces';
import { nextPicks } from './media-picker-stub';
import { renderScripted, type ScriptedAnswer, type SentOperation } from './scripted';

vi.mock('@duncit/media-picker', async () => ({ MediaPickerDialog: (await import('./media-picker-stub')).MediaPickerStub }));

const LIMITS = {
  space_kinds: ['TABLE', 'HALL', 'OTHER'],
  capacity_item_limit: 3,
  space_kind_other_max_length: 40,
  space_label_max_length: 80,
  space_capacity_max: 1000,
  table_label_max_length: 20,
  table_seats_max: 50,
};
const HALL: VenueSpaceSource = { label: 'Main hall', capacity: 40, kind: 'HALL' };
const TABLE: VenueSpaceSource = { label: 'Table number 5', capacity: 1, kind: 'TABLE', ai_enabled: true, table_id: 't5', photo_url: 'https://cdn.test/t5.jpg' };

const edit = (sources: VenueSpaceSource[], props: Partial<VenueSpacesEditorProps> = {}) => {
  const onChange = vi.fn<(next: VenueSpaceValues[]) => Promise<void>>().mockResolvedValue(undefined);
  render(<VenueSpacesEditor spaces={venueSpacesOf({ capacity_items: sources })} limits={LIMITS} onChange={onChange} {...props} />);
  return onChange;
};
const pickKind = (name: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: /What is this capacity for/ }));
  fireEvent.click(screen.getByRole('option', { name }));
};
const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const saveSpace = () => fireEvent.click(screen.getByTestId('space-save'));
const drawer = () => screen.queryByRole('dialog', { name: /space|Edit/ });

beforeEach(() => {
  nextPicks.length = 0;
});

describe('the list of spaces', () => {
  it('shows what each space is, how many people it holds and the total', () => {
    edit([HALL, TABLE]);
    expect(screen.getByTestId('space-0')).toHaveTextContent('Hall · 40 people');
    expect(screen.getByTestId('space-1')).toHaveTextContent('Table · 1 person');
    expect(screen.getByTestId('venue-spaces-total')).toHaveTextContent('41 people in all');
    expect(screen.getByAltText('Photo of Table number 5')).toHaveAttribute('src', 'https://cdn.test/t5.jpg');
  });

  it('offers the AI switch on a table only', () => {
    edit([HALL, TABLE]);
    expect(screen.getAllByRole('switch')).toHaveLength(1);
    expect(screen.getByRole('switch', { name: 'AI table status for Table number 5' })).toBeChecked();
  });

  it('asks what an older space is for', () => {
    edit([{ label: 'Terrace', capacity: 12 }]);
    expect(screen.getByTestId('space-0')).toHaveTextContent('12 people');
    expect(screen.getByText('Tap to say what this is for')).toBeInTheDocument();
  });

  it('says there are none yet, without a total', () => {
    edit([]);
    expect(screen.getByText('No spaces yet. Add your first one.')).toBeInTheDocument();
    expect(screen.queryByTestId('venue-spaces-total')).toBeNull();
  });

  it('stops adding at the server’s limit and says so', () => {
    edit([HALL, TABLE, { label: 'Terrace', capacity: 5, kind: 'HALL' }]);
    expect(screen.getByTestId('space-add')).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('You can add up to 3 spaces.');
  });

  it('turns a table’s AI off in one tap', async () => {
    const onChange = edit([HALL, TABLE]);
    fireEvent.click(screen.getByRole('switch'));
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect(onChange.mock.calls[0][0].map((space) => space.ai_enabled)).toEqual([true, false]);
    expect(onChange.mock.calls[0][0][1]).toMatchObject({ label: 'Table number 5', table_id: 't5' });
  });

  it('shows the server’s reason when a change is refused', async () => {
    edit([HALL, TABLE], { onChange: vi.fn().mockRejectedValue(new Error('Venue is locked')) });
    fireEvent.click(screen.getByRole('switch'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Venue is locked');
  });

  it('removes a space only after a yes', async () => {
    const onChange = edit([HALL, TABLE]);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Main hall' }));
    expect(screen.getByText('Remove Main hall?')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('confirm-dialog-cancel'));
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Remove Main hall' }));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect(onChange.mock.calls[0][0].map((space) => space.label)).toEqual(['Table number 5']);
  });

  it('keeps an owner’s last space, and lets staff empty the list', () => {
    edit([HALL]);
    expect(screen.queryByRole('button', { name: 'Remove Main hall' })).toBeNull();
    edit([TABLE], { mayBeEmpty: true });
    expect(screen.getByRole('button', { name: 'Remove Table number 5' })).toBeInTheDocument();
  });
});

describe('adding a space', () => {
  const add = (sources: VenueSpaceSource[] = [HALL], props: Partial<VenueSpacesEditorProps> = {}) => {
    const onChange = edit(sources, props);
    fireEvent.click(screen.getByTestId('space-add'));
    return onChange;
  };

  it('shows the AI switch the moment Table is chosen, and takes it away for a hall', () => {
    add();
    expect(screen.queryByTestId('space-ai')).toBeNull();
    pickKind('Table');
    expect(within(screen.getByTestId('space-ai')).getByRole('switch', { name: 'AI table status' })).toBeChecked();
    expect(screen.getByText('Needs a camera facing the table.')).toBeInTheDocument();
    expect(screen.getByText('What your team calls it, like Table number 5')).toBeInTheDocument();
    pickKind('Hall');
    expect(screen.queryByTestId('space-ai')).toBeNull();
    expect(screen.getByText('What your team calls it, like Banquet hall')).toBeInTheDocument();
  });

  it('saves a table with its photo and its AI off, then closes', async () => {
    const onChange = add();
    pickKind('Table');
    fireEvent.click(within(screen.getByTestId('space-ai')).getByRole('switch'));
    type(/Name/, ' Table number 7 ');
    type(/How many people/, '4 people');
    expect(screen.getByLabelText(/How many people/)).toHaveValue('4');
    nextPicks.push('https://cdn.test/t7.jpg');
    fireEvent.click(screen.getByRole('button', { name: 'Add photo' }));
    expect(screen.getByRole('dialog', { name: 'Photo (optional)' })).toHaveAttribute('data-device-only', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Pick photo' }));
    expect(screen.getByRole('button', { name: 'Change photo' })).toBeInTheDocument();
    saveSpace();
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect(onChange.mock.calls[0][0]).toHaveLength(2);
    expect(onChange.mock.calls[0][0][1]).toEqual({
      kind: 'TABLE',
      kind_other: '',
      label: 'Table number 7',
      capacity: '4',
      photo_url: 'https://cdn.test/t7.jpg',
      ai_enabled: false,
      table_id: null,
    });
    await waitFor(() => expect(drawer()).toBeNull());
  });

  it('asks what an Other space is', async () => {
    const onChange = add();
    pickKind('Other');
    type(/Name/, 'Deck');
    type(/How many people/, '10');
    saveSpace();
    expect(await screen.findByText('Say what this space is')).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    type(/What is it/, 'Pool side');
    saveSpace();
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect(onChange.mock.calls[0][0][1]).toMatchObject({ kind: 'OTHER', kind_other: 'Pool side', label: 'Deck' });
  });

  it('names everything a blank space is missing, and a name already used', async () => {
    const onChange = add();
    saveSpace();
    expect(await screen.findByText('Choose what this capacity is for')).toBeInTheDocument();
    expect(screen.getByText('Give this space a name')).toBeInTheDocument();
    expect(screen.getByText('Enter how many people it holds')).toBeInTheDocument();
    type(/Name/, 'main HALL');
    expect(await screen.findByText('Another space already has this name')).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps the drawer and what was typed when the server refuses', async () => {
    add([HALL], { onChange: vi.fn().mockRejectedValue(new Error('There is already a table called Deck')) });
    pickKind('Table');
    type(/Name/, 'Deck');
    type(/How many people/, '4');
    saveSpace();
    expect(await screen.findByText('There is already a table called Deck')).toBeInTheDocument();
    expect(screen.getByLabelText(/Name/)).toHaveValue('Deck');
    // A fresh start does not repeat the old refusal.
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(drawer()).toBeNull());
    fireEvent.click(screen.getByTestId('space-add'));
    expect(screen.queryByText('There is already a table called Deck')).toBeNull();
  });

  it('never submits the page’s own form around it', async () => {
    const outer = vi.fn((event: React.FormEvent) => event.preventDefault());
    const onChange = vi.fn();
    render(
      <form onSubmit={outer}>
        <VenueSpacesEditor spaces={[]} limits={LIMITS} onChange={onChange} />
      </form>,
    );
    fireEvent.click(screen.getByTestId('space-add'));
    pickKind('Hall');
    type(/Name/, 'Deck');
    type(/How many people/, '4');
    saveSpace();
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect(outer).not.toHaveBeenCalled();
  });

  it('closes on Escape without saving', async () => {
    const onChange = add();
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Add a space' }), { key: 'Escape' });
    await waitFor(() => expect(drawer()).toBeNull());
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('editing a space', () => {
  it('opens with what is stored, keeps its own name free, and can drop the photo', async () => {
    const onChange = edit([HALL, TABLE]);
    fireEvent.click(screen.getByRole('button', { name: 'Edit Table number 5' }));
    expect(screen.getByRole('dialog', { name: 'Edit Table number 5' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Name/)).toHaveValue('Table number 5');
    type(/How many people/, '6');
    fireEvent.click(screen.getByRole('button', { name: 'Remove photo' }));
    saveSpace();
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect(onChange.mock.calls[0][0][1]).toMatchObject({ label: 'Table number 5', capacity: '6', photo_url: '', table_id: 't5' });
  });

  it('leaves the photo alone when the picker is closed', () => {
    edit([HALL, TABLE]);
    fireEvent.click(screen.getByRole('button', { name: 'Edit Table number 5' }));
    fireEvent.click(screen.getByRole('button', { name: 'Change photo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close picker' }));
    expect(screen.queryByRole('dialog', { name: 'Photo (optional)' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Change photo' })).toBeInTheDocument();
  });
});

describe('the Type & Capacity page', () => {
  const full = (space: VenueSpaceSource) => ({
    __typename: 'VenueCapacityItem', kind: null, kind_other: '', photo_url: '', ai_enabled: false, table_id: null, ...space,
  });
  const venue = (over: object = {}) => ({
    __typename: 'Venue', id: 'v1', status: 'DRAFT', venue_type: 'Cafe', capacity_items: [full(HALL), full(TABLE)], ...over,
  });
  const CONFIG = { venueRegistrationConfig: { __typename: 'VenueRegistrationConfig', venue_types: ['Cafe', 'Studio'], ...LIMITS } };
  const page = (over: object = {}, answers: Record<string, ScriptedAnswer> = {}) => {
    const sent: SentOperation[] = [];
    renderScripted(<VenueTypeSpaces venueId="v1" surface="MWEB" />, { VenueSpaces: { myVenue: venue(over) }, VenueSpacesConfig: CONFIG, ...answers }, sent);
    return () => sent.filter((op) => op.name === 'UpdateVenueSpaces').map((op) => op.variables);
  };
  const pickType = async (name: string) => {
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: /Venue type/ }));
    fireEvent.click(screen.getByRole('option', { name }));
  };

  it('saves the type on its own', async () => {
    const writes = page({}, { UpdateVenueSpaces: { updateVenueSetup: venue({ venue_type: 'Studio' }) } });
    await pickType('Studio');
    fireEvent.click(screen.getByTestId('venue-type-save'));
    expect(await screen.findByTestId('venue-type-saved')).toHaveTextContent('Saved.');
    expect(writes()).toEqual([{ venue_id: 'v1', input: { venue_type: 'Studio' } }]);
    expect(screen.getByTestId('venue-type-save')).toBeDisabled();
  });

  it('shows why the server refused the type', async () => {
    page({ venue_type: null }, { UpdateVenueSpaces: new Error('Select a venue type') });
    await pickType('Cafe');
    fireEvent.click(screen.getByTestId('venue-type-save'));
    expect(await screen.findByTestId('venue-type-error')).toHaveTextContent('Select a venue type');
  });

  it('says it could not save when the refusal carries no words', async () => {
    page({}, { UpdateVenueSpaces: new Error('') });
    await pickType('Studio');
    fireEvent.click(screen.getByTestId('venue-type-save'));
    expect(await screen.findByTestId('venue-type-error')).toHaveTextContent('Could not save. Try again.');
  });

  it('locks an approved venue’s type and says why', async () => {
    page({ status: 'APPROVED' });
    expect(await screen.findByTestId('venue-type-locked')).toHaveTextContent('Your venue type is fixed once the venue is approved.');
    expect(screen.getByRole('combobox', { name: /Venue type/ })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByTestId('venue-type-save')).toBeNull();
  });

  it('saves only the spaces, and shows what the server stored', async () => {
    const stored = venue({ capacity_items: [full(HALL), full({ ...TABLE, ai_enabled: false })] });
    const writes = page({}, { UpdateVenueSpaces: { updateVenueSetup: stored } });
    fireEvent.click(await screen.findByRole('switch'));
    await waitFor(() => expect(screen.getByRole('switch')).not.toBeChecked());
    expect(writes()).toEqual([
      {
        venue_id: 'v1',
        input: {
          capacity_items: [
            { label: 'Main hall', capacity: 40, kind: 'HALL', kind_other: '', photo_url: '', ai_enabled: false, table_id: null },
            { label: 'Table number 5', capacity: 1, kind: 'TABLE', kind_other: '', photo_url: 'https://cdn.test/t5.jpg', ai_enabled: false, table_id: 't5' },
          ],
        },
      },
    ]);
  });

  it('waits, then says a venue could not be loaded and tries again', async () => {
    const answers: Record<string, ScriptedAnswer> = { VenueSpaces: new Error('Venues are down') };
    page({}, answers);
    expect(screen.queryByTestId('venue-type-capacity-load-error')).toBeNull();
    expect(await screen.findByTestId('venue-type-capacity-load-error')).toHaveTextContent('Venues are down');
  });

  it('loads on Try again', async () => {
    const answers: Record<string, ScriptedAnswer> = { VenueSpaces: { myVenue: null }, VenueSpacesConfig: CONFIG };
    renderScripted(<VenueTypeSpaces venueId="v1" surface="PORTALS" />, answers);
    expect(await screen.findByTestId('venue-type-capacity-load-error')).toHaveTextContent('Could not load this venue. Try again.');
    answers.VenueSpaces = { myVenue: venue() };
    fireEvent.click(screen.getByRole('button', { name: /retry|try again/i }));
    expect(await screen.findByTestId('space-0')).toHaveTextContent('Main hall');
  });

  it('sets the type’s Save beside Add space where the page pins its actions', async () => {
    const sent: SentOperation[] = [];
    const Bar = ({ children, testId }: Readonly<{ children: ReactNode; testId: string }>) => <div data-testid={testId}>{children}</div>;
    renderScripted(
      <PinnedActionProvider bar={Bar}>
        <VenueTypeSpaces venueId="v1" surface="MWEB" />
      </PinnedActionProvider>,
      { VenueSpaces: { myVenue: venue() }, VenueSpacesConfig: CONFIG, UpdateVenueSpaces: { updateVenueSetup: venue({ venue_type: 'Studio' }) } },
      sent,
    );
    await pickType('Studio');
    const bar = screen.getByTestId('space-add-bar');
    expect(within(bar).getByTestId('space-add')).toBeInTheDocument();
    fireEvent.click(within(bar).getByTestId('venue-type-save'));
    expect(await screen.findByTestId('venue-type-saved')).toHaveTextContent('Saved.');
    expect(sent.filter((op) => op.name === 'UpdateVenueSpaces').map((op) => op.variables)).toEqual([{ venue_id: 'v1', input: { venue_type: 'Studio' } }]);
  });
});
