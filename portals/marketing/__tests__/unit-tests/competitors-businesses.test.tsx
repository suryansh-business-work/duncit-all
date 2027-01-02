import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { useApolloClient } from '@apollo/client/react';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { flush, renderWithProviders } from '../testkit';
import {
  businessesMock,
  deleteBusinessMock,
  makeBusiness,
  makeSettings,
  makeSource,
  ownSourcesMock,
  saveBusinessMock,
  seeTours,
  settingsMock,
  STORE,
  updateSourceMock,
  WEIGHTS,
  type Asked,
} from '../mocks/competitors.mock';

const userCtx = vi.hoisted(() => ({ roles: ['MARKETING_MANAGER'] as string[] }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: { user_id: 'u1', roles: userCtx.roles } }),
}));
const dialogs = vi.hoisted(() => ({ notify: vi.fn(), confirm: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notify: dialogs.notify, useConfirm: () => dialogs.confirm }));

import { COMPETITOR_BUSINESSES } from '../../src/pages/competitors/queries';
import CompetitorsSettingsPage from '../../src/pages/competitors/settings';

/** Settings › Businesses: what each is, our own accounts in it, and what its score is made of. */

/** Stands in for the next poll while a business is read: the businesses are read again. */
function PollNow() {
  const client = useApolloClient();
  return (
    <button type="button" onClick={() => client.refetchQueries({ include: [COMPETITOR_BUSINESSES] })}>
      poll
    </button>
  );
}

const open = (mocks: MockedResponse[]) => renderWithProviders(<CompetitorsSettingsPage />, { mocks: [...mocks, settingsMock()], initialEntries: ['/competitors/settings?selectedtab=businesses'] });
const card = async (id = 'b1') => within(await screen.findByTestId(`business-card-${id}`));
const unfold = async (title: string, id = 'b1') => {
  const inside = await card(id);
  fireEvent.click(inside.getByRole('button', { name: title }));
  return inside;
};
const save = (inside: ReturnType<typeof within>) => inside.getByTestId('form-actions-row-submit');
const chip = (inside: ReturnType<typeof within>, name: string, value: string) => {
  const box = inside.getByRole('combobox', { name });
  fireEvent.change(box, { target: { value } });
  fireEvent.keyDown(box, { key: 'Enter' });
};

beforeEach(() => {
  vi.clearAllMocks();
  dialogs.confirm.mockResolvedValue(true);
  userCtx.roles = ['MARKETING_MANAGER'];
  seeTours();
});

describe('the businesses', () => {
  it('are waited for', async () => {
    open([businessesMock(undefined, { waits: true })]);
    expect(await screen.findByTestId('businesses-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('businesses-empty')).not.toBeInTheDocument();
  });

  it('each have a card that says whether it is active', async () => {
    open([businessesMock([makeBusiness(), { ...STORE, is_active: false }])]);
    expect(await card()).toBeTruthy();
    expect(screen.getByText('Pods')).toBeInTheDocument();
    expect(screen.getByText('Small meetups')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText('Paused')).toBeInTheDocument();
    // Nothing is drawn, or read, before it is unfolded.
    expect(screen.queryByTestId('business-form')).not.toBeInTheDocument();
  });

  it('say there is none yet', async () => {
    open([businessesMock([])]);
    const empty = within(await screen.findByTestId('businesses-empty'));
    expect(empty.getByText('No business yet')).toBeInTheDocument();
  });

  it('that could not be read are never said to be none', async () => {
    open([businessesMock([], { failWith: 'The database is busy' })]);
    expect(await screen.findByTestId('competitors-error')).toHaveTextContent('The database is busy');
    expect(screen.queryByTestId('businesses-empty')).not.toBeInTheDocument();
  });

  it('cannot be added or deleted by an editor', async () => {
    userCtx.roles = ['MARKETING_EDITOR'];
    open([businessesMock()]);
    const inside = await unfold('Details');
    expect(screen.queryByTestId('add-business')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete business' })).not.toBeInTheDocument();
    const fields = within(await inside.findByTestId('business-form'));
    expect(fields.getByRole('textbox', { name: /^Business name/ })).toBeDisabled();
    expect(fields.getByRole('combobox', { name: 'Keywords' })).toBeDisabled();
    expect(fields.getByRole('switch', { name: 'Active' })).toBeDisabled();
    expect(fields.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });
});

describe('adding one', () => {
  const add = async () => {
    fireEvent.click(await screen.findByTestId('add-business'));
    return within(screen.getByRole('form', { name: 'Business details' }));
  };

  it('sends what was typed, the lists without blanks or repeats, and shows it', async () => {
    const asked: Asked = [];
    open([businessesMock([], { times: 1 }), businessesMock([makeBusiness()]), saveBusinessMock(undefined, { asked })]);
    const fields = await add();
    expect(screen.queryByTestId('add-business')).not.toBeInTheDocument();
    expect(screen.queryByTestId('businesses-empty')).not.toBeInTheDocument();
    fireEvent.change(fields.getByRole('textbox', { name: /^Business name/ }), { target: { value: ' Pods ' } });
    fireEvent.change(fields.getByRole('textbox', { name: /^What it does/ }), { target: { value: 'Small meetups' } });
    chip(fields, 'Keywords', '  meetup ');
    chip(fields, 'Keywords', 'meetup');
    chip(fields, 'Keywords', 'football');
    chip(fields, 'Cities', 'Lucknow');
    fireEvent.click(fields.getByRole('switch', { name: 'Active' }));
    fireEvent.click(save(fields));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Saved', 'success'));
    expect(asked).toEqual([{ id: null, input: { name: 'Pods', description: 'Small meetups', keywords: ['meetup', 'football'], cities: ['Lucknow'], is_active: false, weights: null } }]);
    expect(await card()).toBeTruthy();
    expect(screen.queryByRole('form', { name: 'Business details' })).not.toBeInTheDocument();
    expect(screen.getByTestId('add-business')).toBeInTheDocument();
  });

  it('needs a name', async () => {
    const asked: Asked = [];
    open([businessesMock([]), saveBusinessMock(undefined, { asked })]);
    const fields = await add();
    expect(save(fields)).toBeDisabled();
    chip(fields, 'Cities', 'Lucknow');
    await waitFor(() => expect(save(fields)).toBeEnabled());
    fireEvent.click(save(fields));
    expect(await fields.findByText('Give it a name of at least 2 characters.')).toBeInTheDocument();
    expect(asked).toEqual([]);
  });

  it('says what is wrong with a keyword, not only that something is', async () => {
    open([businessesMock([]), saveBusinessMock()]);
    const fields = await add();
    fireEvent.change(fields.getByRole('textbox', { name: /^Business name/ }), { target: { value: 'Pods' } });
    chip(fields, 'Keywords', 'x'.repeat(61));
    fireEvent.click(save(fields));
    await waitFor(() => expect(fields.getByRole('combobox', { name: 'Keywords' })).toHaveAttribute('aria-invalid', 'true'));
    expect(fields.getByText('Keep it under 60 characters.')).toBeInTheDocument();
  });

  it('takes 30 keywords and no more', async () => {
    open([businessesMock([]), saveBusinessMock()]);
    const fields = await add();
    fireEvent.change(fields.getByRole('textbox', { name: /^Business name/ }), { target: { value: 'Pods' } });
    for (let index = 0; index < 31; index += 1) chip(fields, 'Keywords', `word ${index}`);
    fireEvent.click(save(fields));
    expect(await fields.findByText('Add up to 30.')).toBeInTheDocument();
  });

  it('stays open with what was typed when it is refused, and can be cancelled', async () => {
    open([businessesMock([]), saveBusinessMock(undefined, { failWith: 'There is already a Pods' })]);
    const fields = await add();
    fireEvent.change(fields.getByRole('textbox', { name: /^Business name/ }), { target: { value: 'Pods' } });
    fireEvent.click(save(fields));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('There is already a Pods', 'error'));
    expect(fields.getByRole('textbox', { name: /^Business name/ })).toHaveValue('Pods');
    fireEvent.click(fields.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('form', { name: 'Business details' })).not.toBeInTheDocument();
    expect(screen.getByTestId('businesses-empty')).toBeInTheDocument();
  });
});

describe('one business', () => {
  it('is changed without losing its own weights', async () => {
    const asked: Asked = [];
    open([businessesMock([makeBusiness({ weights: [{ key: 'REACH', weight: 40 }] })]), saveBusinessMock(undefined, { asked })]);
    const inside = await unfold('Details');
    const fields = within(await inside.findByTestId('business-form'));
    expect(fields.getByRole('textbox', { name: /^Business name/ })).toHaveValue('Pods');
    expect(fields.getByText('meetup')).toBeInTheDocument();
    expect(fields.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
    expect(save(fields)).toBeDisabled();
    fireEvent.change(fields.getByRole('textbox', { name: /^What it does/ }), { target: { value: 'Meetups' } });
    await waitFor(() => expect(save(fields)).toBeEnabled());
    fireEvent.click(save(fields));
    await waitFor(() => expect(asked).toEqual([{ id: 'b1', input: { name: 'Pods', description: 'Meetups', keywords: ['meetup'], cities: ['Lucknow'], is_active: true, weights: [{ key: 'REACH', weight: 40 }] } }]));
  });

  it('keeps what is being typed when a read of it ends', async () => {
    const asked: Asked = [];
    renderWithProviders(
      <>
        <CompetitorsSettingsPage />
        <PollNow />
      </>,
      {
        mocks: [businessesMock([makeBusiness({ syncing: true })], { times: 1, asked }), businessesMock([makeBusiness({ last_synced_at: '2026-12-01T06:00:00.000Z' })], { asked }), settingsMock()],
        initialEntries: ['/competitors/settings?selectedtab=businesses'],
      },
    );
    const inside = await unfold('Details');
    const fields = within(await inside.findByTestId('business-form'));
    fireEvent.change(fields.getByRole('textbox', { name: /^What it does/ }), { target: { value: 'Meetups for pets' } });
    await waitFor(() => expect(save(fields)).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'poll' }));
    await waitFor(() => expect(asked).toHaveLength(2));
    await act(flush);
    expect(fields.getByRole('textbox', { name: /^What it does/ })).toHaveValue('Meetups for pets');
    expect(save(fields)).toBeEnabled();
  });

  it('is deleted once that is confirmed, saying what goes with it', async () => {
    const asked: Asked = [];
    open([businessesMock(undefined, { times: 1 }), businessesMock([STORE]), deleteBusinessMock({ asked })]);
    fireEvent.click((await card()).getByRole('button', { name: 'Delete business' }));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Deleted', 'success'));
    expect(dialogs.confirm).toHaveBeenCalledExactlyOnceWith({
      title: 'Delete Pods?',
      message: 'Its scores, comparisons and suggestions are deleted with it. This cannot be undone.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    expect(asked).toEqual([{ id: 'b1' }]);
    await waitFor(() => expect(screen.queryByTestId('business-card-b1')).not.toBeInTheDocument());
  });

  it('is kept when that is not confirmed', async () => {
    const asked: Asked = [];
    dialogs.confirm.mockResolvedValue(false);
    open([businessesMock(), deleteBusinessMock({ asked })]);
    fireEvent.click((await card()).getByRole('button', { name: 'Delete business' }));
    await waitFor(() => expect(dialogs.confirm).toHaveBeenCalledTimes(1));
    expect(asked).toEqual([]);
    expect(dialogs.notify).not.toHaveBeenCalled();
  });

  it('is kept when the server refuses, with the reason', async () => {
    open([businessesMock(), deleteBusinessMock({ failWith: 'Misfits is only in this business' })]);
    fireEvent.click((await card()).getByRole('button', { name: 'Delete business' }));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Misfits is only in this business', 'error'));
    expect(await card()).toBeTruthy();
  });
});

describe('our own accounts in it', () => {
  it('are read once they are unfolded, and again when one changes', async () => {
    const asked: Asked = [];
    open([businessesMock(), ownSourcesMock(undefined, { asked }), updateSourceMock()]);
    await card();
    expect(asked).toEqual([]);
    const inside = await unfold('Our accounts');
    fireEvent.click(await inside.findByRole('switch', { name: 'Read this' }));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Saved', 'success'));
    await waitFor(() => expect(asked).toEqual([{ business_id: 'b1' }, { business_id: 'b1' }]));
    expect(inside.getByText('Our own accounts in this business. Duncit’s score is made from these.')).toBeInTheDocument();
  });

  it('are never said to be none while they are being read', async () => {
    open([businessesMock(), ownSourcesMock([makeSource({ owner: 'OWN', owner_id: 'b1' })], { waits: true })]);
    const inside = await unfold('Our accounts');
    await waitFor(() => expect(inside.getByRole('button', { name: 'Our accounts' })).toHaveAttribute('aria-expanded', 'true'));
    expect(inside.getByTestId('own-sources-loading')).toBeInTheDocument();
    expect(inside.queryByTestId('sources-empty')).not.toBeInTheDocument();
  });

  it('say why they could not be read', async () => {
    open([businessesMock(), ownSourcesMock([], { failWith: 'Business not found' })]);
    const inside = await unfold('Our accounts');
    expect(await inside.findByRole('alert')).toHaveTextContent('Business not found');
  });

  it('say there are none', async () => {
    open([businessesMock(), ownSourcesMock([])]);
    const inside = await unfold('Our accounts');
    expect(await inside.findByTestId('sources-empty')).toBeInTheDocument();
  });
});

describe('its own weights', () => {
  const OWN = [{ key: 'REACH' as const, weight: 40 }];

  it('are those of Settings until it is given its own, starting from them', async () => {
    const asked: Asked = [];
    open([businessesMock(), saveBusinessMock(undefined, { asked })]);
    const inside = await unfold('Score weights');
    expect(await inside.findByText('Follows the score weights of Settings.')).toBeInTheDocument();
    const toggle = inside.getByRole('switch', { name: 'Use its own weights' });
    expect(toggle).not.toBeChecked();
    expect(toggle).toHaveAccessibleDescription('When on, this business is scored with its own weights. Turning it off saves straight away.');
    fireEvent.click(toggle);
    const fields = within(inside.getByRole('form', { name: 'Score weights' }));
    await waitFor(() => expect(fields.getByRole('spinbutton', { name: 'Reach' })).toHaveValue(10));
    // Switching it on changes nothing by itself; back off it needs no saving.
    expect(asked).toEqual([]);
    fireEvent.change(fields.getByRole('spinbutton', { name: 'Reach' }), { target: { value: '50' } });
    await waitFor(() => expect(save(fields)).toBeEnabled());
    fireEvent.click(save(fields));
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(asked[0]).toMatchObject({ id: 'b1', input: { name: 'Pods', weights: WEIGHTS.map(({ key, weight }) => ({ key, weight: key === 'REACH' ? 50 : weight })) } });
  });

  it('switched on and off again without saving sends nothing', async () => {
    const asked: Asked = [];
    open([businessesMock(), saveBusinessMock(undefined, { asked })]);
    const inside = await unfold('Score weights');
    const toggle = await inside.findByRole('switch', { name: 'Use its own weights' });
    fireEvent.click(toggle);
    fireEvent.click(toggle);
    expect(inside.getByText('Follows the score weights of Settings.')).toBeInTheDocument();
    expect(asked).toEqual([]);
  });

  it('switched off are cleared, so it follows Settings again', async () => {
    const asked: Asked = [];
    open([businessesMock([makeBusiness({ weights: OWN })], { times: 1 }), businessesMock([makeBusiness()]), saveBusinessMock(undefined, { asked })]);
    const inside = await unfold('Score weights');
    const toggle = await inside.findByRole('switch', { name: 'Use its own weights' });
    expect(toggle).toBeChecked();
    expect(within(inside.getByRole('form', { name: 'Score weights' })).getByRole('spinbutton', { name: 'Reach' })).toHaveValue(40);
    fireEvent.click(toggle);
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Saved', 'success'));
    expect(asked[0]).toMatchObject({ id: 'b1', input: { weights: null } });
    expect(inside.getByText('Follows the score weights of Settings.')).toBeInTheDocument();
  });

  it('stay shown as its own when clearing them was refused', async () => {
    open([businessesMock([makeBusiness({ weights: OWN })]), saveBusinessMock(undefined, { failWith: 'Access denied' })]);
    const inside = await unfold('Score weights');
    fireEvent.click(await inside.findByRole('switch', { name: 'Use its own weights' }));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Access denied', 'error'));
    await waitFor(() => expect(inside.getByRole('switch', { name: 'Use its own weights' })).toBeChecked());
  });

  it('cannot be switched by an editor', async () => {
    userCtx.roles = ['MARKETING_EDITOR'];
    open([businessesMock([makeBusiness({ weights: OWN })])]);
    const inside = await unfold('Score weights');
    expect(await inside.findByRole('switch', { name: 'Use its own weights' })).toBeDisabled();
    expect(inside.getByRole('spinbutton', { name: 'Reach' })).toBeDisabled();
  });

  it('are shown before the settings are read', async () => {
    renderWithProviders(<CompetitorsSettingsPage />, {
      mocks: [businessesMock(), settingsMock(makeSettings(), { waits: true })],
      initialEntries: ['/competitors/settings?selectedtab=businesses'],
    });
    const inside = await unfold('Score weights');
    fireEvent.click(await inside.findByRole('switch', { name: 'Use its own weights' }));
    expect(inside.getByRole('spinbutton', { name: 'Reach' })).toHaveValue(0);
  });
});
