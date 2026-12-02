import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { WebsiteCampaign } from '@duncit/gql-types';
import { renderCampaigns, settled, whereabouts } from '../campaign-testkit';
import {
  answer,
  apiValues,
  combineMock,
  componentsMock,
  draftMock,
  editorMocks,
  EDITOR_PERMISSIONS,
  makeCampaign,
  makeCampaignComponent,
  makeConflict,
  permissionsMock,
  previewMock,
  refuse,
  sitesMock,
} from '../mocks/website-experience.mock';

const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));
vi.mock('../../src/components/DateTimeField', async () => ({ default: (await import('../mocks/website-fields.mock')).MomentBox }));
vi.mock('../../src/components/MediaPickerField', async () => ({ default: (await import('../mocks/website-fields.mock')).MediaBox }));

import { EXPERIENCE_COMPONENTS, EXPERIENCE_PERMISSIONS } from '../../src/pages/website-experience/queries';
import { AUTOSAVE_MS } from '../../src/pages/website-experience/editor/useLocalDraft';
import WebsiteCampaignEditorPage from '../../src/pages/website-campaigns/editor';
import {
  CREATE_WEBSITE_CAMPAIGN,
  PUBLISH_WEBSITE_CAMPAIGN,
  UPDATE_WEBSITE_CAMPAIGN,
  VALIDATE_WEBSITE_CAMPAIGN,
  WEBSITE_CAMPAIGN,
  WEBSITE_CAMPAIGN_TEMPLATES,
} from '../../src/pages/website-campaigns/queries';

/** The campaign editor: its six steps, what is kept, what is published, and what stops it. */

type Asked = Record<string, unknown>[];
const NEW = '/campaigns/website/new';
const EDIT = '/campaigns/website/c1/edit';

const saved = (over: Partial<WebsiteCampaign> = {}) => answer(WEBSITE_CAMPAIGN, { record: makeCampaign(over) });
const update = (asked: Asked = [], over: Partial<WebsiteCampaign> = {}) => answer(UPDATE_WEBSITE_CAMPAIGN, ({ expected_version }) => ({ record: makeCampaign({ version: Number(expected_version) + 1, ...over }) }), asked);
const publish = (asked: Asked = []) => answer(PUBLISH_WEBSITE_CAMPAIGN, { record: makeCampaign({ status: 'ACTIVE', version: 4, live_version: 4 }) }, asked);
const create = (asked: Asked = []) => answer(CREATE_WEBSITE_CAMPAIGN, { record: makeCampaign({ version: 1 }) }, asked);
const validation = (over: Record<string, unknown> = {}, asked: Asked = []) =>
  answer(VALIDATE_WEBSITE_CAMPAIGN, { validation: { __typename: 'WebsiteExperienceValidation', ok: true, issues: [], conflicts: [], ...over } }, asked);

const openNew = (mocks: MockedResponse[] = [], search = '', draftAsked: Asked = []) =>
  renderCampaigns(<WebsiteCampaignEditorPage />, { mocks: [...mocks, ...editorMocks(draftAsked)], entry: `${NEW}${search}` });
const openSaved = (mocks: MockedResponse[] = [], step = 'basics', over: Partial<WebsiteCampaign> = {}, draftAsked: Asked = []) =>
  renderCampaigns(<WebsiteCampaignEditorPage />, { mocks: [...mocks, saved(over), ...editorMocks(draftAsked)], entry: `${EDIT}?step=${step}`, path: '/campaigns/website/:id/edit' });

const ready = () => screen.findByTestId('website-campaigns-editor');
const onStep = (key: string) => screen.findByTestId(`campaign-step-${key}`);
const type = (name: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const dialog = async () => within(await screen.findByRole('dialog'));
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
const inputOf = (asked: Asked, at = 0) => asked[at].input as Record<string, unknown>;

beforeEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  localStorage.clear();
});
// What a save started is let finish.
afterEach(async () => {
  vi.useRealTimers();
  await settled();
});

describe('a new campaign', () => {
  it('starts blank, and is not kept until it has a name', async () => {
    const asked: Asked = [];
    openNew([create(asked)]);
    await ready();
    expect(screen.getByRole('heading', { name: 'New website campaign' })).toBeInTheDocument();
    press('Save draft');
    expect(await screen.findByText('Use at least 3 characters.')).toBeInTheDocument();
    expect(asked).toEqual([]);
  });

  it('is kept half done, once however often it is sent, and goes on at its own address', async () => {
    const asked: Asked = [];
    openNew([create(asked)], '?step=basics');
    await ready();
    type(/^Name/, 'Diwali offer');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Duncit Ads' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Duncit Main Website' }));
    press('Save draft');
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/website/c1/edit?step=basics'));
    expect(asked[0]).toMatchObject({ template: null, client_key: expect.stringMatching(/^[\w-]{36}$/) });
    // The websites in their own order, whichever was ticked first.
    expect(inputOf(asked)).toMatchObject({ name: 'Diwali offer', sites: ['MAIN', 'ADS'], components: [], variants: [], starts_at: null, ends_at: null, timezone: 'Asia/Kolkata', priority: 50, goal: 'CTA_CLICK' });
    expect(toasts.notifySuccess).toHaveBeenCalledWith('Diwali offer is saved.');
  });

  it('starts from a template with components of its own', async () => {
    const asked: Asked = [];
    const template = {
      __typename: 'WebsiteCampaignTemplate',
      key: 'referral',
      name: 'Referral promotion',
      description: 'Asks visitors to bring a friend.',
      objective: 'REFERRALS',
      sites: ['MAIN'],
      components: [makeCampaignComponent({ id: 'tpl-bar-1' })],
    };
    openNew([answer(WEBSITE_CAMPAIGN_TEMPLATES, { websiteCampaignTemplates: [template] }), create(asked)], '?template=referral');
    await ready();
    expect(screen.getByLabelText(/^Name/)).toHaveValue('Referral promotion');
    press('Save draft');
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(asked[0].template).toBe('referral');
    const [component] = inputOf(asked).components as { id: string; type: string }[];
    expect(component.type).toBe('ANNOUNCEMENT_BAR');
    expect(component.id).not.toBe('tpl-bar-1');
  });

  it('says when the template is gone', async () => {
    openNew([answer(WEBSITE_CAMPAIGN_TEMPLATES, { websiteCampaignTemplates: [] })], '?template=old');
    expect(await screen.findByText('This template does not exist any more.')).toBeInTheDocument();
  });
});

describe('the components', () => {
  const addIt = async (component: string) => {
    press('Add a component');
    fireEvent.click((await dialog()).getByText(component));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  };
  const row = (name: string) => within(screen.getByRole('region', { name }));
  const option = async (name: string, item: string) => {
    fireEvent.click(row(name).getByRole('button', { name: `Options for ${name}` }));
    fireEvent.click(await screen.findByRole('menuitem', { name: item }));
  };

  it('are added from what fits the chosen websites, grouped by what they are for', async () => {
    const asked: Asked = [];
    openSaved([update(asked)], 'placement', { components: [] });
    await ready();
    expect(screen.getByText('No components yet')).toBeInTheDocument();
    press('Add a component');
    const picker = await dialog();
    expect(picker.getByText('Promotion')).toBeInTheDocument();
    expect(picker.getByText('A dialog over the page. One at a time, within the visitor safeguards.')).toBeInTheDocument();
    fireEvent.click(picker.getByText('Promotional popup'));
    expect(await screen.findByRole('region', { name: 'Promotional popup' })).toBeInTheDocument();
    await addIt('Landing page');
    // There is one page of its own at most.
    press('Add a component');
    expect((await dialog()).queryByText('A page of its own, inside the website’s header and footer.')).not.toBeInTheDocument();
    fireEvent.click((await dialog()).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    // A page has no pages to be kept to.
    expect(row('Landing page').queryByRole('combobox', { name: 'Pages' })).not.toBeInTheDocument();
    press('Save draft');
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(inputOf(asked).components).toEqual([
      expect.objectContaining({ type: 'PROMO_POPUP', placement: 'POPUP', enabled: true, frequency: 'ONCE_PER_SESSION' }),
      expect.objectContaining({ type: 'LANDING_PAGE', placement: 'PAGE' }),
    ]);
  });

  it('are turned off, copied, moved and taken out, each with its own figures kept', async () => {
    const asked: Asked = [];
    openSaved([update(asked)], 'placement', { components: [makeCampaignComponent(), makeCampaignComponent({ id: 'comp-pop-1', type: 'PROMO_POPUP', placement: 'POPUP', values: apiValues({ heading: 'Hello', theme: 'SITE' }) })] });
    await ready();
    fireEvent.click(row('Announcement bar').getByRole('switch', { name: 'On' }));
    await option('Announcement bar', 'Duplicate');
    expect(await screen.findByRole('region', { name: 'Announcement bar 2' })).toBeInTheDocument();
    await option('Promotional popup', 'Move up');
    await option('Announcement bar 1', 'Move down');
    await option('Announcement bar 2', 'Remove');
    const ask = await dialog();
    expect(ask.getByText('Remove Announcement bar 2?')).toBeInTheDocument();
    fireEvent.click(ask.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Announcement bar 2' })).not.toBeInTheDocument());
    await closed();
    press('Save draft');
    await waitFor(() => expect(asked).toHaveLength(1));
    const components = inputOf(asked).components as { id: string; enabled: boolean }[];
    expect(components.map(({ id, enabled }) => `${id}:${enabled}`)).toEqual(['comp-pop-1:true', 'comp-bar-1:false']);
  });

  it('stay when the question is answered with no', async () => {
    openSaved([], 'placement');
    await ready();
    await option('Announcement bar', 'Remove');
    fireEvent.click((await dialog()).getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByRole('region', { name: 'Announcement bar' })).toBeInTheDocument();
  });

  it('ask for the websites first', async () => {
    openSaved([], 'placement', { sites: [], components: [] });
    await ready();
    expect(screen.getByText(/Pick the websites in the Basics step/)).toBeInTheDocument();
  });

  it('are written one open at a time, with what is wrong named on each', async () => {
    const bare = makeCampaignComponent({ id: 'comp-pop-1', type: 'PROMO_POPUP', placement: 'POPUP', enabled: false, values: apiValues({ theme: 'SITE' }) });
    openSaved([], 'content', { components: [makeCampaignComponent(), bare] });
    await ready();
    expect(within(screen.getByTestId('component-0')).getByRole('textbox', { name: /^Heading/ })).toHaveValue('Diwali offer');
    expect(within(screen.getByTestId('component-1')).getByText('Off')).toBeInTheDocument();
    press('Next');
    expect(await screen.findByText('Needs fixing')).toBeInTheDocument();
    expect(await onStep('content')).toBeInTheDocument();
    fireEvent.click(within(screen.getByTestId('component-1')).getByRole('button', { name: /Promotional popup/ }));
    expect(await within(screen.getByTestId('component-1')).findByText('This is needed.')).toBeInTheDocument();
    expect(screen.getByTestId('component-0').querySelector('[aria-expanded="true"]')).toBeNull();
  });

  it('close again, so a long list can be looked over', async () => {
    openSaved([], 'content');
    await ready();
    const bar = within(screen.getByTestId('component-0'));
    expect(bar.getByRole('button', { name: /Announcement bar/ })).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(bar.getByRole('button', { name: /Announcement bar/ }));
    expect(bar.getByRole('button', { name: /Announcement bar/ })).toHaveAttribute('aria-expanded', 'false');
  });

  it('have to show something, which is said until one does', async () => {
    openSaved([], 'placement');
    await ready();
    const on = row('Announcement bar').getByRole('switch', { name: 'On' });
    fireEvent.click(on);
    press('Next');
    expect(await screen.findByText('Nothing would show: add a component, or turn one on.')).toBeInTheDocument();
    fireEvent.click(on);
    await waitFor(() => expect(screen.queryByText(/Nothing would show/)).not.toBeInTheDocument());
    press('Next');
    expect(await onStep('content')).toBeInTheDocument();
  });

  it('have to be there before the next step opens', async () => {
    openSaved([], 'placement', { components: [] });
    await ready();
    press('Next');
    expect(await screen.findByText('Nothing would show: add a component, or turn one on.')).toBeInTheDocument();
    expect(await onStep('placement')).toBeInTheDocument();
  });

  it('stop for a visitor who converted, when that is asked for', async () => {
    const asked: Asked = [];
    openSaved([update(asked)], 'rules');
    await ready();
    fireEvent.click(screen.getByRole('switch', { name: 'Stop showing it to a visitor who converted' }));
    press('Save draft');
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(inputOf(asked).components).toEqual([expect.objectContaining({ suppress_after_conversion: true })]);
  });

  it('need a website to be on', async () => {
    openSaved([], 'basics');
    await ready();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Duncit Main Website' }));
    press('Next');
    expect(await screen.findByText('Pick at least one website.')).toBeInTheDocument();
  });

  it('have nothing to write while there is none', async () => {
    openSaved([], 'rules', { components: [] });
    await ready();
    expect(screen.getByText('Add a component in the Placement step first.')).toBeInTheDocument();
  });

  it('lose what was written for a website alone when the website is taken off', async () => {
    const asked: Asked = [];
    const bar = makeCampaignComponent({ site_overrides: [{ __typename: 'WebsiteComponentOverride', site: 'ADS', values: apiValues({ heading: 'Ads' }) }] });
    openSaved([update(asked)], 'basics', { sites: ['MAIN', 'ADS'], components: [bar] });
    await ready();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Duncit Ads' }));
    press('Save draft');
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(inputOf(asked)).toMatchObject({ sites: ['MAIN'], components: [expect.objectContaining({ site_overrides: [] })] });
  });
});

describe('saving', () => {
  it('sends the version it was opened on, and then the one the save made', async () => {
    const asked: Asked = [];
    openSaved([update(asked)], 'content');
    await ready();
    type(/^Heading/, 'Three for one');
    press('Save draft');
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(asked[0]).toMatchObject({ id: 'c1', expected_version: 3 });
    expect(inputOf(asked).components).toEqual([expect.objectContaining({ id: 'comp-bar-1', values: expect.objectContaining({ heading: 'Three for one' }) })]);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save draft' })).toBeEnabled());
    press('Save draft');
    await waitFor(() => expect(asked).toHaveLength(2));
    expect(asked[1]).toMatchObject({ expected_version: 4 });
  });

  it('says that somebody else changed it, and loads theirs when asked to', async () => {
    const conflict = refuse(UPDATE_WEBSITE_CAMPAIGN, 'Changed by somebody else', { code: 'VERSION_CONFLICT', current_version: 5 });
    const newest = answer(WEBSITE_CAMPAIGN, { record: makeCampaign({ name: 'Theirs', version: 5 }) });
    const first = answer(WEBSITE_CAMPAIGN, { record: makeCampaign() }, [], 1);
    renderCampaigns(<WebsiteCampaignEditorPage />, { mocks: [conflict, first, newest, ...editorMocks()], entry: `${EDIT}?step=basics`, path: '/campaigns/website/:id/edit' });
    await ready();
    type(/^Name/, 'Mine');
    press('Save draft');
    const ask = await dialog();
    expect(ask.getByText('Somebody else changed this')).toBeInTheDocument();
    expect(ask.getByText(/drops the changes on this page/)).toBeInTheDocument();
    fireEvent.click(ask.getByRole('button', { name: 'Load the newest' }));
    await waitFor(() => expect(screen.getByLabelText(/^Name/)).toHaveValue('Theirs'));
    expect(toasts.notifyError).not.toHaveBeenCalled();
  });

  it('keeps the work on the page when the person stays', async () => {
    openSaved([refuse(UPDATE_WEBSITE_CAMPAIGN, 'Changed', { code: 'VERSION_CONFLICT' })]);
    await ready();
    type(/^Name/, 'Mine');
    press('Save draft');
    fireEvent.click((await dialog()).getByRole('button', { name: 'Stay here' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByLabelText(/^Name/)).toHaveValue('Mine');
  });

  it('puts what the server refuses on its field, and opens the step it stands on', async () => {
    const issues = [
      { path: 'components[0].values.cta_url', message: 'Links to evil.example are not allowed here.' },
      { path: 'name', message: 'Plain text only: no HTML.' },
    ];
    openSaved([refuse(UPDATE_WEBSITE_CAMPAIGN, 'x', { code: 'BAD_USER_INPUT', issues })], 'basics');
    await ready();
    press('Save draft');
    expect(await onStep('content')).toBeInTheDocument();
    expect(await screen.findByText('Links to evil.example are not allowed here.')).toBeInTheDocument();
    expect(screen.getByText('2 things need fixing before it can be saved.')).toBeInTheDocument();
    expect(toasts.notifyError).not.toHaveBeenCalled();
  });

  it('lets Basics be passed before the button its goal counts is written, and asks for it in Content', async () => {
    const noButton = makeCampaignComponent({ values: apiValues({ heading: 'Happy Diwali', theme: 'BRAND', align: 'CENTER', sticky: false }) });
    openSaved([], 'basics', { components: [noButton] });
    await ready();
    press('Next');
    expect(await onStep('placement')).toBeInTheDocument();
    press('Next');
    const content = await onStep('content');
    expect(within(content).queryByTestId('goal-notice')).not.toBeInTheDocument();
    press('Next');
    const notice = await within(content).findByTestId('goal-notice');
    expect(notice).toHaveTextContent('A press is counted only on a button: give a component Button text and a Button link in the Content step, or pick another goal.');
    const bar = within(screen.getByTestId('component-0'));
    fireEvent.change(bar.getByRole('textbox', { name: /^Button text/ }), { target: { value: 'Book a pod' } });
    // What the goal missed was said of the components as they were: it goes once they change.
    await waitFor(() => expect(within(content).queryByTestId('goal-notice')).not.toBeInTheDocument());
    fireEvent.change(await bar.findByRole('textbox', { name: /^Button link/ }), { target: { value: '/pods' } });
    press('Next');
    expect(await onStep('rules')).toBeInTheDocument();
  });

  it.each([
    ['timezone', 'schedule', 'This zone is not known.'],
    ['goal', 'content', 'A lead is counted when a form is sent: add a Lead form in the Content step, or pick another goal.'],
    ['components[0].placement', 'placement', 'This place is taken.'],
  ])('says what is wrong with %s on the step it is asked on', async (path, step, message) => {
    openSaved([refuse(UPDATE_WEBSITE_CAMPAIGN, 'x', { code: 'BAD_USER_INPUT', issues: [{ path, message }] })], 'basics');
    await ready();
    press('Save draft');
    expect(within(await onStep(step)).getByText(message)).toBeInTheDocument();
  });

  it('says what is wrong with the sections of a page above all of them', async () => {
    const landing = makeCampaignComponent({ id: 'comp-page-1', type: 'LANDING_PAGE', placement: 'PAGE', values: apiValues({ heading: 'Hi', page_slug: 'diwali', sections: [] }) });
    openSaved([refuse(UPDATE_WEBSITE_CAMPAIGN, 'x', { code: 'BAD_USER_INPUT', issues: [{ path: 'components[0].values.sections', message: 'At most 6.' }] })], 'content', { components: [landing] });
    await ready();
    press('Save draft');
    expect(await screen.findByText('At most 6.')).toBeInTheDocument();
  });

  it('does not take an empty answer for a save', async () => {
    openSaved([answer(UPDATE_WEBSITE_CAMPAIGN, { record: null })]);
    await ready();
    press('Save draft');
    await waitFor(() => expect(toasts.notifyError).toHaveBeenCalledWith('It could not be saved. Try again.'));
    expect(toasts.notifySuccess).not.toHaveBeenCalled();
  });

  it('says why anything else went wrong, and lets it be tried again', async () => {
    const asked: Asked = [];
    openSaved([refuse(UPDATE_WEBSITE_CAMPAIGN, 'The database is away'), update(asked)]);
    await ready();
    press('Save draft');
    await waitFor(() => expect(toasts.notifyError).toHaveBeenCalledWith('The database is away'));
    expect(screen.getAllByText('The database is away').length).toBeGreaterThan(0);
    press('Save draft');
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(screen.queryByText('The database is away')).not.toBeInTheDocument();
  });

  it('asks before work is left behind', async () => {
    openSaved();
    await ready();
    type(/^Name/, 'Mine');
    press('Back to website campaigns');
    fireEvent.click((await dialog()).getAllByRole('button')[0]);
    await settled();
    expect(whereabouts()).toContain('/campaigns/website/c1/edit');
  });
});

describe('work kept in this browser', () => {
  const KEY = 'duncit.marketing.website-campaigns.c1';
  const keep = (name: string, version = 3) => {
    const values = { name, description: '', objective: 'OFFER', goal: 'CTA_CLICK', sites: ['MAIN'], components: [], variants: [], utm_campaign: '', starts_at: '', ends_at: '', timezone: 'Asia/Kolkata', priority: '50' };
    localStorage.setItem(KEY, JSON.stringify({ version, saved_at: '2026-11-30T06:30:00.000Z', values }));
  };

  it('is kept a second after the last change, and forgotten once it is saved', async () => {
    openSaved([update()]);
    await ready();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    type(/^Name/, 'Half');
    type(/^Name/, 'Half written');
    expect(localStorage.getItem(KEY)).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_MS + 50));
    expect(JSON.parse(localStorage.getItem(KEY) ?? '{}')).toMatchObject({ version: 3, values: { name: 'Half written' } });
    vi.useRealTimers();
    press('Save draft');
    await waitFor(() => expect(localStorage.getItem(KEY)).toBeNull());
  });

  it('is offered on the next visit, and brought back when it is wanted', async () => {
    keep('From before');
    openSaved();
    expect(await screen.findByText('This browser kept work from 30 Nov 2026 · 12:00 that was not saved.')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Name/)).toHaveValue('Diwali offer');
    press('Bring it back');
    expect(screen.getByLabelText(/^Name/)).toHaveValue('From before');
    expect(screen.queryByTestId('found-draft')).not.toBeInTheDocument();
  });

  it('is thrown away when it is not, and says when the record moved on', async () => {
    keep('From before', 2);
    openSaved();
    expect(await screen.findByText(/The record was changed since\./)).toBeInTheDocument();
    press('Discard it');
    expect(screen.queryByTestId('found-draft')).not.toBeInTheDocument();
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(screen.getByLabelText(/^Name/)).toHaveValue('Diwali offer');
  });

  it('is done without where the browser keeps nothing', async () => {
    const refuse = (key: string) => {
      if (key === KEY) throw new Error('blocked');
      return null;
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse);
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse);
    openSaved();
    await ready();
    expect(screen.queryByTestId('found-draft')).not.toBeInTheDocument();
    type(/^Name/, 'Mine');
    await waitFor(() => expect(set).toHaveBeenCalledWith(KEY, expect.any(String)), { timeout: 3000 });
    expect(screen.getByLabelText(/^Name/)).toHaveValue('Mine');
  });
});

describe('publishing', () => {
  it('opens the first step something is missing on, and sends nothing', async () => {
    const asked: Asked = [];
    openSaved([update(asked), validation()], 'review', { components: [makeCampaignComponent({ values: apiValues({ cta_label: 'Go', cta_url: '/a', theme: 'BRAND' }) })] });
    await ready();
    press('Save and publish');
    expect(await onStep('content')).toBeInTheDocument();
    expect(await screen.findByText('This is needed.')).toBeInTheDocument();
    expect(asked).toEqual([]);
  });

  it('saves, publishes the version the save made, and opens the campaign', async () => {
    const [saves, publishes]: [Asked, Asked] = [[], []];
    openSaved([update(saves), publish(publishes), validation()], 'review');
    await ready();
    press('Save and publish');
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/website/c1'));
    expect(saves).toHaveLength(1);
    expect(publishes).toEqual([{ id: 'c1', expected_version: 4, accept_conflicts: false }]);
    expect(toasts.notifySuccess).toHaveBeenCalledWith('Diwali offer is published.');
  });

  it('asks first when it meets something, listing it, and is sent accepted only on a yes', async () => {
    const publishes: Asked = [];
    const meets = refuse(PUBLISH_WEBSITE_CAMPAIGN, 'x', { code: 'CONFLICTS', conflicts: [makeConflict()] });
    openSaved([update(), meets, publish(publishes), validation()], 'review');
    await ready();
    press('Save and publish');
    const ask = await dialog();
    expect(ask.getByText('It meets something else')).toBeInTheDocument();
    expect(ask.getByText('Warning: Duncit Main Website, Above the header')).toBeInTheDocument();
    expect(ask.getByRole('link', { name: 'Referral bar' })).toHaveAttribute('href', '/campaigns/website/c9');
    expect(ask.getByText('Visitors see this one.')).toBeInTheDocument();
    expect(ask.getByText('Change the dates of one of them.')).toBeInTheDocument();
    fireEvent.click(ask.getByRole('button', { name: 'Publish anyway' }));
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/website/c1'));
    expect(publishes).toEqual([{ id: 'c1', expected_version: 4, accept_conflicts: true }]);
  });

  it('stays, saved, on a no', async () => {
    const publishes: Asked = [];
    openSaved([update(), refuse(PUBLISH_WEBSITE_CAMPAIGN, 'x', { code: 'CONFLICTS', conflicts: [makeConflict({ winner: 'OTHER', other_kind: 'OCCASION', other_id: 'o1' })] }), publish(publishes), validation()], 'review');
    await ready();
    press('Save and publish');
    const ask = await dialog();
    expect(ask.getByText('Visitors see the other one.')).toBeInTheDocument();
    expect(ask.getByRole('link', { name: 'Referral bar' })).toHaveAttribute('href', '/occasions/website/o1');
    fireEvent.click(ask.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(publishes).toEqual([]);
    expect(whereabouts()).toContain('/edit');
  });

  it('is never sent accepted when the two cannot run together', async () => {
    const publishes: Asked = [];
    openSaved([update(), refuse(PUBLISH_WEBSITE_CAMPAIGN, 'x', { code: 'CONFLICTS', conflicts: [makeConflict({ severity: 'BLOCKING' })] }), publish(publishes), validation()], 'review');
    await ready();
    press('Save and publish');
    const ask = await dialog();
    expect(ask.getByText('It cannot run together with something else')).toBeInTheDocument();
    expect(ask.queryByRole('button', { name: 'Publish anyway' })).not.toBeInTheDocument();
    fireEvent.click(ask.getByRole('button', { name: 'Change it' }));
    expect(await onStep('schedule')).toBeInTheDocument();
    expect(publishes).toEqual([]);
  });

  it('of a new campaign that meets something keeps it at its own address', async () => {
    const template = { __typename: 'WebsiteCampaignTemplate', key: 'bar', name: 'Bar', description: '', objective: 'OFFER', sites: ['MAIN'], components: [makeCampaignComponent({ id: 'tpl-bar-1' })] };
    openNew(
      [answer(WEBSITE_CAMPAIGN_TEMPLATES, { websiteCampaignTemplates: [template] }), create(), refuse(PUBLISH_WEBSITE_CAMPAIGN, 'x', { code: 'CONFLICTS', conflicts: [makeConflict()] }), validation()],
      '?template=bar&step=review',
    );
    await ready();
    press('Save and publish');
    fireEvent.click((await dialog()).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/website/c1/edit'));
  });

  it('is a manager’s: an editor saves', async () => {
    const asked: Asked = [];
    renderCampaigns(<WebsiteCampaignEditorPage />, {
      mocks: [update(asked), validation(), saved(), permissionsMock(EDITOR_PERMISSIONS), sitesMock(), componentsMock(), previewMock(), draftMock(), combineMock()],
      entry: `${EDIT}?step=review`,
      path: '/campaigns/website/:id/edit',
    });
    await ready();
    expect(screen.queryByRole('button', { name: 'Save and publish' })).not.toBeInTheDocument();
    press('Save draft');
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(whereabouts()).toContain('/edit');
  });
});

describe('the last look', () => {
  it('says in short what the campaign is, and that nothing stands in its way', async () => {
    const asked: Asked = [];
    openSaved([validation({}, asked)], 'review', { starts_at: '2027-01-01T13:00:00.000Z' });
    const step = within(await onStep('review'));
    expect(await step.findByText('Nothing to fix, and it meets nothing on the websites.')).toBeInTheDocument();
    for (const text of ['Diwali offer', 'Duncit Main Website', 'Offer', 'A press on a button', '1 Jan 2027 · 18:30', 'Until it is paused', 'Announcement bar: Above the header']) expect(step.getByText(text)).toBeInTheDocument();
    expect(asked[0]).toMatchObject({ id: 'c1', input: { name: 'Diwali offer' } });
  });

  it('leaves blank what a campaign that was only begun does not have', async () => {
    openNew([validation()], '?step=review');
    const step = within(await onStep('review'));
    // Its name and its websites.
    expect(step.getAllByText('—')).toHaveLength(2);
  });

  it('lists every mistake with the way to its step, and everything it would meet', async () => {
    const issues = [{ __typename: 'WebsiteExperienceIssue', path: 'components[0].values.heading', message: 'This is needed.' }];
    openSaved([validation({ ok: false, issues, conflicts: [makeConflict({ severity: 'BLOCKING' })] })], 'review');
    const step = within(await onStep('review'));
    expect(await step.findByText('These need fixing before it can be published:')).toBeInTheDocument();
    expect(step.getByText('Cannot run together: Duncit Main Website, Above the header')).toBeInTheDocument();
    fireEvent.click(step.getByRole('button', { name: 'Content' }));
    expect(await onStep('content')).toBeInTheDocument();
  });

  it('is taken again when asked, and says when it could not be', async () => {
    const asked: Asked = [];
    openSaved([refuse(VALIDATE_WEBSITE_CAMPAIGN, 'Timed out'), validation({}, asked)], 'review');
    expect(await screen.findByText('Timed out')).toBeInTheDocument();
    press('Check again');
    expect(await screen.findByText('Nothing to fix, and it meets nothing on the websites.')).toBeInTheDocument();
    expect(asked).toHaveLength(1);
  });
});

describe('an A/B test', () => {
  it('shares visitors out, changes a component in one variant, and is sent as a whole', async () => {
    const asked: Asked = [];
    openSaved([update(asked)], 'content');
    await ready();
    press('Start an A/B test');
    const control = within(screen.getByTestId('variant-A'));
    expect(control.getByText('The control shows the campaign as it is.')).toBeInTheDocument();
    const b = within(screen.getByTestId('variant-B'));
    expect(b.getByText(/Nothing differs in this component/)).toBeInTheDocument();
    fireEvent.mouseDown(b.getByRole('combobox', { name: 'Write a field differently' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Heading' }));
    fireEvent.change(b.getByRole('textbox', { name: /^Heading/ }), { target: { value: 'LAST DAY' } });
    press('Add a variant');
    expect(screen.getByText('The shares add up to 100%.')).toBeInTheDocument();
    fireEvent.change(within(screen.getByTestId('variant-C')).getByRole('spinbutton'), { target: { value: '40' } });
    expect(screen.getByText('The shares add up to 107%.')).toBeInTheDocument();
    press('Next');
    expect(await screen.findByText('The shares add up to 107%; they must add up to 100%.')).toBeInTheDocument();
    expect(await onStep('content')).toBeInTheDocument();
    // Said of shares that have changed since, it is said no more.
    fireEvent.change(within(screen.getByTestId('variant-C')).getByRole('spinbutton'), { target: { value: '33' } });
    await waitFor(() => expect(screen.queryByText(/they must add up to 100%/)).not.toBeInTheDocument());
    press('Remove variant C');
    press('Save draft');
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(inputOf(asked).variants).toEqual([
      { key: 'A', name: 'Control', weight: 50, overrides: [] },
      { key: 'B', name: 'Variant B', weight: 50, overrides: [{ component_id: 'comp-bar-1', values: { heading: 'LAST DAY' } }] },
    ]);
  });

  it('is written for the component that is picked', async () => {
    openSaved([], 'content', {
      components: [makeCampaignComponent(), makeCampaignComponent({ id: 'comp-pop-1', type: 'PROMO_POPUP', placement: 'POPUP', values: apiValues({ heading: 'Hello', theme: 'SITE' }) })],
      variants: [
        { __typename: 'WebsiteCampaignVariant', key: 'A', name: 'Control', weight: 50, overrides: [] },
        { __typename: 'WebsiteCampaignVariant', key: 'B', name: 'Louder', weight: 50, overrides: [{ __typename: 'WebsiteCampaignVariantOverride', component_id: 'comp-pop-1', values: apiValues({ heading: 'HELLO' }) }] },
      ],
    });
    await ready();
    const b = within(screen.getByTestId('variant-B'));
    fireEvent.mouseDown(b.getByRole('combobox', { name: 'Component' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Promotional popup' }));
    expect(b.getByRole('textbox', { name: /^Heading/ })).toHaveValue('HELLO');
    fireEvent.change(b.getByRole('textbox', { name: /^Heading/ }), { target: { value: 'HI THERE' } });
    fireEvent.click(b.getByRole('button', { name: 'Stop writing Heading differently' }));
    expect(b.getByText(/Nothing differs in this component/)).toBeInTheDocument();
  });

  it('keeps what differs in one component while another is written', async () => {
    const asked: Asked = [];
    const override = (component_id: string, heading: string) => ({ __typename: 'WebsiteCampaignVariantOverride' as const, component_id, values: apiValues({ heading }) });
    openSaved([update(asked)], 'content', {
      components: [makeCampaignComponent(), makeCampaignComponent({ id: 'comp-pop-1', type: 'PROMO_POPUP', placement: 'POPUP', values: apiValues({ heading: 'Hello', theme: 'SITE' }) })],
      variants: [
        { __typename: 'WebsiteCampaignVariant', key: 'A', name: 'Control', weight: 50, overrides: [] },
        { __typename: 'WebsiteCampaignVariant', key: 'B', name: 'Louder', weight: 50, overrides: [override('comp-bar-1', 'BAR'), override('comp-pop-1', 'POPUP')] },
      ],
    });
    await ready();
    const b = within(screen.getByTestId('variant-B'));
    fireEvent.mouseDown(b.getByRole('combobox', { name: 'Write a field differently' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Badge' }));
    fireEvent.change(b.getByRole('textbox', { name: /^Badge/ }), { target: { value: 'New' } });
    press('Save draft');
    await waitFor(() => expect(asked).toHaveLength(1));
    expect((inputOf(asked).variants as { overrides: unknown }[])[1].overrides).toEqual([
      { component_id: 'comp-bar-1', values: { heading: 'BAR', badge: 'New' } },
      { component_id: 'comp-pop-1', values: { heading: 'POPUP' } },
    ]);
  });

  it('ends when its last variant goes, or at once', async () => {
    openSaved([], 'content');
    await ready();
    press('Start an A/B test');
    press('Remove variant B');
    expect(screen.queryByTestId('variant-A')).not.toBeInTheDocument();
    press('Start an A/B test');
    press('Remove the test');
    expect(screen.getByRole('button', { name: 'Start an A/B test' })).toBeInTheDocument();
  });

  it('has nothing to change in a campaign without components', async () => {
    openSaved([], 'content', { components: [] });
    await ready();
    press('Start an A/B test');
    expect(within(screen.getByTestId('variant-B')).queryByRole('combobox')).not.toBeInTheDocument();
  });
});

describe('when it runs', () => {
  it('is picked on the campaign’s clock, or left to the publish and the pause', async () => {
    const asked: Asked = [];
    openSaved([update(asked)], 'schedule', { ends_at: '2027-02-01T13:00:00.000Z' });
    await ready();
    expect(screen.getByText(/Leave it empty to start as it is published\. Time in Asia\/Kolkata\./)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Starts'), { target: { value: new Date(2027, 0, 1, 18, 30).toISOString() } });
    press('Clear Ends');
    press('Save draft');
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(inputOf(asked)).toMatchObject({ starts_at: '2027-01-01T13:00:00.000Z', ends_at: null });
  });
});

describe('the preview beside it', () => {
  it('is asked to draw the unsaved campaign in place of the saved one', async () => {
    const asked: Asked = [];
    openSaved([], 'content', {}, asked);
    await ready();
    type(/^Heading/, 'Three for one');
    await waitFor(() => {
      const { campaign, campaign_id } = (asked.at(-1) as { input: { campaign: { components: { values: { heading: string } }[] }; campaign_id: string } }).input;
      expect(campaign_id).toBe('c1');
      expect(campaign.components[0].values.heading).toBe('Three for one');
    });
  });

  it('opens on the websites that are chosen, and on any of them before one is', async () => {
    openSaved([], 'basics', { sites: [] });
    await ready();
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Website' }));
    expect(await screen.findAllByRole('option')).toHaveLength(4);
  });

  it('offers the campaign’s own page once it has an address', async () => {
    const landing = makeCampaignComponent({ id: 'comp-page-1', type: 'LANDING_PAGE', placement: 'PAGE', values: apiValues({ heading: 'Hi', page_slug: 'diwali' }) });
    openSaved([], 'basics', { components: [landing] });
    await ready();
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Page' }));
    expect(await screen.findByRole('option', { name: 'Its own page' })).toHaveAttribute('data-value', '/campaign/diwali');
  });
});

describe('opening it', () => {
  it('is not for somebody who may not change it', async () => {
    renderCampaigns(<WebsiteCampaignEditorPage />, { mocks: [permissionsMock(['CAMPAIGN_VIEW']), saved(), sitesMock(), componentsMock()], entry: EDIT, path: '/campaigns/website/:id/edit' });
    expect(await screen.findByTestId('no-access')).toBeInTheDocument();
  });

  it('says when there is no such campaign, and when something failed', async () => {
    renderCampaigns(<WebsiteCampaignEditorPage />, { mocks: [answer(WEBSITE_CAMPAIGN, { record: null }), ...editorMocks()], entry: EDIT, path: '/campaigns/website/:id/edit' });
    expect(await screen.findByText('This website campaign does not exist.')).toBeInTheDocument();
  });

  it('says why the components could not be read', async () => {
    renderCampaigns(<WebsiteCampaignEditorPage />, { mocks: [refuse(EXPERIENCE_COMPONENTS, 'Access denied'), permissionsMock(), sitesMock(), saved()], entry: EDIT, path: '/campaigns/website/:id/edit' });
    expect(await screen.findByText('Access denied')).toBeInTheDocument();
  });

  it('says why it is not known what the person may do', async () => {
    renderCampaigns(<WebsiteCampaignEditorPage />, { mocks: [refuse(EXPERIENCE_PERMISSIONS, 'Signed out'), sitesMock(), componentsMock(), saved()], entry: EDIT, path: '/campaigns/website/:id/edit' });
    expect(await screen.findByText('Signed out')).toBeInTheDocument();
  });
});
