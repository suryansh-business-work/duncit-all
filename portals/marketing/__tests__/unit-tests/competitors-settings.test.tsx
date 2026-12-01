import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { businessesMock, makeSettings, seeTours, settingsMock, updateSettingsMock, WEIGHTS, type Asked } from '../mocks/competitors.mock';

const userCtx = vi.hoisted(() => ({ user: { user_id: 'u1', roles: ['MARKETING_MANAGER'] } as { user_id: string; roles: string[] } | null }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: userCtx.user }),
}));
const dialogs = vi.hoisted(() => ({ notify: vi.fn(), confirm: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notify: dialogs.notify, useConfirm: () => dialogs.confirm }));

import CompetitorsSettingsPage from '../../src/pages/competitors/settings';
import { DIMENSIONS } from '../../src/pages/competitors/types';

/** Marketing › Competitors › Settings: the sync, the AI and the search, the weights and Intel. */

const open = (mocks: MockedResponse[], tab = '') => renderWithProviders(<CompetitorsSettingsPage />, { mocks: [businessesMock(), ...mocks], initialEntries: [`/competitors/settings${tab && `?selectedtab=${tab}`}`] });
const form = async () => within(await screen.findByRole('form', { name: 'Competitor settings' }));
const save = (inside: ReturnType<typeof within>) => inside.getByTestId('form-actions-row-submit');

beforeEach(() => {
  vi.clearAllMocks();
  userCtx.user = { user_id: 'u1', roles: ['MARKETING_MANAGER'] };
  seeTours();
});

describe('the page', () => {
  it('waits for the settings, with nothing in their place, and needs no business', async () => {
    renderWithProviders(<CompetitorsSettingsPage />, { mocks: [businessesMock([]), settingsMock(undefined, { waits: true })], initialEntries: ['/competitors/settings'] });
    expect(await screen.findByTestId('settings-loading')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Competitor Settings' })).toBeInTheDocument();
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
    expect(screen.queryByTestId('business-picker')).not.toBeInTheDocument();
  });

  it('says why they could not be read', async () => {
    open([settingsMock(undefined, { failWith: 'The database is busy' })]);
    expect(await screen.findByRole('alert')).toHaveTextContent('The database is busy');
    expect(screen.queryByTestId('settings-loading')).not.toBeInTheDocument();
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
  });

  it('has a tab to each part', async () => {
    open([settingsMock()]);
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Sync', 'AI and search', 'Score weights', 'Businesses', 'Intel']);
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Sync');
    await form();
    fireEvent.click(screen.getByRole('tab', { name: 'Intel' }));
    expect(await screen.findByTestId('intel-documents')).toHaveTextContent('3 documents are in Intel.');
  });

  it.each([[{ user_id: 'u1', roles: ['MARKETING_EDITOR'] }], [null]])('is read only for anyone but a manager', async (user) => {
    userCtx.user = user;
    open([settingsMock()]);
    expect(await screen.findByText('Only a marketing manager can change these settings.')).toBeInTheDocument();
    const fields = await form();
    expect(fields.getByRole('switch', { name: 'Read accounts by themselves' })).toBeDisabled();
    expect(fields.getByRole('spinbutton', { name: 'Hours between reads' })).toBeDisabled();
    expect(fields.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });
});

describe('what competitors are read through', () => {
  it('says each is ready', async () => {
    open([settingsMock()]);
    const card = within(await screen.findByTestId('competitor-connections'));
    for (const name of ['Google search (Serper)', 'Instagram', 'YouTube', 'WhatsApp']) expect(card.getByText(`${name}: ready`)).toBeInTheDocument();
    expect(card.queryByRole('link')).not.toBeInTheDocument();
  });

  it('leads to where each missing one is connected; WhatsApp is linked in CRM, so it has only its hint', async () => {
    open([settingsMock(makeSettings({ search_ready: false, instagram_ready: false, youtube_ready: false, whatsapp_ready: false }))]);
    const card = within(await screen.findByTestId('competitor-connections'));
    for (const name of ['Google search (Serper)', 'Instagram', 'YouTube', 'WhatsApp']) expect(card.getByText(`${name}: not connected`)).toBeInTheDocument();
    expect(card.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Connect Google search (Serper)', '/settings/integrations?selectedtab=SERPER'],
      ['Connect Instagram', '/settings/social-accounts'],
      ['Connect YouTube', '/settings/social-accounts'],
    ]);
    expect(card.getByText('Groups one of the numbers linked in CRM › WhatsApp is in. Messages are kept without their sender.')).toBeInTheDocument();
  });
});

describe('Sync', () => {
  it('shows what is saved, with the range of every number, and cannot be saved unchanged', async () => {
    open([settingsMock()]);
    const fields = await form();
    expect(fields.getByRole('switch', { name: 'Read accounts by themselves' })).toBeChecked();
    expect(fields.getByRole('switch', { name: 'Read accounts by themselves' })).toHaveAccessibleDescription('Off: only Read now reads them.');
    const hours = fields.getByRole('spinbutton', { name: 'Hours between reads' });
    expect(hours).toHaveValue(24);
    expect(hours).toHaveAccessibleDescription('From 6 to 168');
    expect(hours).toHaveAttribute('min', '6');
    expect(hours).toHaveAttribute('max', '168');
    expect(fields.getAllByRole('spinbutton')).toHaveLength(5);
    expect(fields.queryByRole('switch', { name: 'Compare businesses by themselves' })).not.toBeInTheDocument();
    expect(save(fields)).toBeDisabled();
  });

  it('sends only its own settings, as numbers, and shows what the server answered', async () => {
    const asked: Asked = [];
    const saved = makeSettings({ sync_enabled: false, sync_every_hours: 12 });
    open([settingsMock(undefined, { times: 1 }), settingsMock(saved), updateSettingsMock(saved, { asked })]);
    const fields = await form();
    fireEvent.click(fields.getByRole('switch', { name: 'Read accounts by themselves' }));
    fireEvent.change(fields.getByRole('spinbutton', { name: 'Hours between reads' }), { target: { value: '12' } });
    await waitFor(() => expect(save(fields)).toBeEnabled());
    fireEvent.click(save(fields));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Saved', 'success'));
    expect(asked).toEqual([
      { input: { sync_enabled: false, auto_attach_links: true, read_whatsapp: true, sync_every_hours: 12, posts_per_source: 25, pages_per_site: 8, messages_per_group: 100, retention_days: 180 } },
    ]);
    const after = await form();
    await waitFor(() => expect(after.getByRole('switch', { name: 'Read accounts by themselves' })).not.toBeChecked());
    expect(after.getByRole('spinbutton', { name: 'Hours between reads' })).toHaveValue(12);
    await waitFor(() => expect(save(after)).toBeDisabled());
  });

  it.each([
    ['5', 'Enter 6 or more.'],
    ['169', 'Enter 168 or less.'],
    ['6.5', 'Enter a whole number.'],
    ['', 'Enter a whole number.'],
  ])('refuses "%s" hours between reads: %s', async (value, message) => {
    open([settingsMock()]);
    const fields = await form();
    const hours = fields.getByRole('spinbutton', { name: 'Hours between reads' });
    fireEvent.change(hours, { target: { value } });
    expect(await fields.findByText(message)).toBeInTheDocument();
    expect(hours).toHaveAttribute('aria-invalid', 'true');
    expect(save(fields)).toBeDisabled();
  });

  it('keeps what was typed when it is refused', async () => {
    open([settingsMock(), updateSettingsMock(undefined, { failWith: 'Access denied' })]);
    const fields = await form();
    const days = fields.getByRole('spinbutton', { name: 'Days posts are kept' });
    fireEvent.change(days, { target: { value: '90' } });
    await waitFor(() => expect(save(fields)).toBeEnabled());
    fireEvent.click(save(fields));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Access denied', 'error'));
    expect(days).toHaveValue(90);
  });
});

describe('AI and search', () => {
  it('sends its own switches and numbers', async () => {
    const asked: Asked = [];
    open([settingsMock(), updateSettingsMock(undefined, { asked })], 'ai');
    const fields = await form();
    expect(screen.getByText('Both use AI, and a search also uses Serper credits.')).toBeInTheDocument();
    fireEvent.click(fields.getByRole('switch', { name: 'Search the internet for new competitors' }));
    fireEvent.change(fields.getByRole('spinbutton', { name: 'Suggestions for each comparison' }), { target: { value: '5' } });
    await waitFor(() => expect(save(fields)).toBeEnabled());
    fireEvent.click(save(fields));
    await waitFor(() => expect(asked).toEqual([{ input: { analysis_enabled: true, discovery_enabled: true, analysis_every_days: 7, suggestions_per_analysis: 5, discovery_every_days: 14, candidates_per_search: 15 } }]));
  });
});

describe('Intel', () => {
  it('says how many documents it holds, and sends its own switches', async () => {
    const asked: Asked = [];
    open([settingsMock(), updateSettingsMock(undefined, { asked })], 'intel');
    const fields = await form();
    expect(screen.getByTestId('intel-documents')).toHaveTextContent('3 documents are in Intel.');
    expect(fields.queryByRole('spinbutton')).not.toBeInTheDocument();
    fireEvent.click(fields.getByRole('switch', { name: 'Use Intel’s shared files in comparisons' }));
    await waitFor(() => expect(save(fields)).toBeEnabled());
    fireEvent.click(save(fields));
    await waitFor(() => expect(asked).toEqual([{ input: { intel_index: true, intel_own_knowledge: true } }]));
  });
});

describe('Score weights', () => {
  const weights = async () => within(await screen.findByRole('form', { name: 'Score weights' }));

  it('has every dimension, with what it measures', async () => {
    open([settingsMock(makeSettings({ weights: [{ key: 'REACH', weight: 40 }] }))], 'weights');
    const fields = await weights();
    expect(fields.getAllByRole('spinbutton')).toHaveLength(DIMENSIONS.length);
    expect(fields.getByRole('spinbutton', { name: 'Reach' })).toHaveValue(40);
    expect(fields.getByRole('spinbutton', { name: 'Growth' })).toHaveAccessibleDescription('Followers gained in 30 days. 50 means no change.');
    // A dimension nobody weighed counts for nothing.
    expect(fields.getByRole('spinbutton', { name: 'Growth' })).toHaveValue(0);
    expect(save(fields)).toBeDisabled();
  });

  it('sends every one of them', async () => {
    const asked: Asked = [];
    open([settingsMock(), updateSettingsMock(undefined, { asked })], 'weights');
    const fields = await weights();
    fireEvent.change(fields.getByRole('spinbutton', { name: 'Community' }), { target: { value: '25' } });
    await waitFor(() => expect(save(fields)).toBeEnabled());
    fireEvent.click(save(fields));
    await waitFor(() => expect(asked).toEqual([{ input: { weights: WEIGHTS.map(({ key, weight }) => ({ key, weight: key === 'COMMUNITY' ? 25 : weight })) } }]));
    expect(dialogs.notify).toHaveBeenCalledWith('Saved', 'success');
  });

  it('refuses one over 100, and a score made of nothing', async () => {
    open([settingsMock(makeSettings({ weights: [{ key: 'REACH', weight: 40 }] }))], 'weights');
    const fields = await weights();
    const reach = fields.getByRole('spinbutton', { name: 'Reach' });
    fireEvent.change(reach, { target: { value: '101' } });
    expect(await fields.findByText('Enter 100 or less.')).toBeInTheDocument();
    fireEvent.change(reach, { target: { value: '0' } });
    expect(await fields.findByText('At least one weight must be above 0.')).toBeInTheDocument();
    expect(save(fields)).toBeDisabled();
    fireEvent.change(fields.getByRole('spinbutton', { name: 'Growth' }), { target: { value: '10' } });
    await waitFor(() => expect(save(fields)).toBeEnabled());
  });

  it('are read only for an editor', async () => {
    userCtx.user = { user_id: 'u1', roles: ['MARKETING_EDITOR'] };
    open([settingsMock()], 'weights');
    const fields = await weights();
    for (const field of fields.getAllByRole('spinbutton')) expect(field).toBeDisabled();
    expect(fields.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });
});
