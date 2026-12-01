import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { WebsiteOccasion } from '@duncit/gql-types';
import { renderCampaigns, settled, whereabouts } from '../campaign-testkit';
import { answer, apiValues, editorMocks, makeConflict, makeOccasion, makeOccasionComponent, refuse } from '../mocks/website-experience.mock';

const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));
vi.mock('../../src/components/DateTimeField', async () => ({ default: (await import('../mocks/website-fields.mock')).MomentBox }));
vi.mock('../../src/components/MediaPickerField', async () => ({ default: (await import('../mocks/website-fields.mock')).MediaBox }));

import WebsiteOccasionEditorPage from '../../src/pages/website-occasions/editor';
import {
  CREATE_WEBSITE_OCCASION,
  PUBLISH_WEBSITE_OCCASION,
  UPDATE_WEBSITE_OCCASION,
  VALIDATE_WEBSITE_OCCASION,
  WEBSITE_OCCASION,
  WEBSITE_OCCASION_TEMPLATES,
  WEBSITE_OCCASION_TYPES,
} from '../../src/pages/website-occasions/queries';

/** The occasion editor: its switches, its pages, and dates that repeat or move. */

type Asked = Record<string, unknown>[];
const EDIT = '/occasions/website/o1/edit';
const TYPES = [
  { __typename: 'WebsiteOccasionType', key: 'CUSTOM', name: 'Something else', movable: false },
  { __typename: 'WebsiteOccasionType', key: 'CHRISTMAS', name: 'Christmas', movable: false },
  { __typename: 'WebsiteOccasionType', key: 'DIWALI', name: 'Diwali', movable: true },
];
const typesMock = () => answer(WEBSITE_OCCASION_TYPES, { websiteOccasionTypes: TYPES });
const update = (asked: Asked = []) => answer(UPDATE_WEBSITE_OCCASION, ({ expected_version }) => ({ record: makeOccasion({ version: Number(expected_version) + 1 }) }), asked);
const validation = (over: Record<string, unknown> = {}) => answer(VALIDATE_WEBSITE_OCCASION, { validation: { __typename: 'WebsiteExperienceValidation', ok: true, issues: [], conflicts: [], ...over } });

const openSaved = (mocks: MockedResponse[] = [], step = 'basics', over: Partial<WebsiteOccasion> = {}, draftAsked: Asked = []) =>
  renderCampaigns(<WebsiteOccasionEditorPage />, {
    mocks: [...mocks, answer(WEBSITE_OCCASION, { record: makeOccasion(over) }), typesMock(), ...editorMocks(draftAsked)],
    entry: `${EDIT}?step=${step}`,
    path: '/occasions/website/:id/edit',
  });
const openNew = (mocks: MockedResponse[] = [], search = '') => renderCampaigns(<WebsiteOccasionEditorPage />, { mocks: [...mocks, typesMock(), ...editorMocks()], entry: `/occasions/website/new${search}` });

const ready = () => screen.findByTestId('website-occasions-editor');
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const inputOf = (asked: Asked, at = 0) => asked[at].input as Record<string, unknown>;
const pick = async (label: string | RegExp, option: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: label }));
  fireEvent.click(await screen.findByRole('option', { name: option }));
};
/** A moment on the clock in India. */
const at = (year: number, month: number, day: number) => new Date(year, month - 1, day, 0, 0).toISOString();

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});
afterEach(settled);

describe('a new occasion', () => {
  it('needs to be of some kind, and says which kinds move', async () => {
    const asked: Asked = [];
    openNew([answer(CREATE_WEBSITE_OCCASION, { record: makeOccasion({ version: 1 }) }, asked)]);
    await ready();
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Diwali lights' } });
    press('Save draft');
    expect(await screen.findByText('This is needed.')).toBeInTheDocument();
    expect(asked).toEqual([]);
    await pick(/Occasion/, 'Diwali (the date moves)');
    press('Save draft');
    await waitFor(() => expect(whereabouts()).toBe('/occasions/website/o1/edit?step=basics'));
    expect(inputOf(asked)).toMatchObject({ name: 'Diwali lights', occasion_type: 'DIWALI', recurrence: 'NONE', windows: [], sites: [] });
    expect(asked[0]).toMatchObject({ template: null });
  });

  it('starts from a template, with the years to give when its date moves', async () => {
    const template = { __typename: 'WebsiteOccasionTemplate', key: 'diwali', name: 'Diwali', description: 'Lights and a greeting', occasion_type: 'DIWALI', components: [makeOccasionComponent({ id: 'tpl-1' })] };
    openNew([answer(WEBSITE_OCCASION_TEMPLATES, { websiteOccasionTemplates: [template] })], '?template=diwali&step=schedule');
    await ready();
    expect(screen.getByRole('radio', { name: /Dates of each year/ })).toBeChecked();
    expect(screen.getByTestId('window-0')).toBeInTheDocument();
  });

  it('says when the template is gone', async () => {
    openNew([answer(WEBSITE_OCCASION_TEMPLATES, { websiteOccasionTemplates: [] })], '?template=old');
    expect(await screen.findByText('This template does not exist any more.')).toBeInTheDocument();
  });

  it('says when there is no such occasion', async () => {
    renderCampaigns(<WebsiteOccasionEditorPage />, { mocks: [answer(WEBSITE_OCCASION, { record: null }), typesMock(), ...editorMocks()], entry: EDIT, path: '/occasions/website/:id/edit' });
    expect(await screen.findByText('This website occasion does not exist.')).toBeInTheDocument();
  });
});

describe('what it shows', () => {
  it('is turned on and off a component at a time, and kept to pages as a whole', async () => {
    const asked: Asked = [];
    openSaved([update(asked)], 'placement', {
      components: [makeOccasionComponent(), makeOccasionComponent({ id: 'comp-confetti', type: 'CONFETTI', placement: 'OVERLAY', enabled: false, values: apiValues({ intensity: 'LOW' }) })],
    });
    await ready();
    const row = (name: string) => within(screen.getByRole('region', { name }));
    fireEvent.click(row('Greeting strip').getByRole('switch', { name: 'On' }));
    fireEvent.click(row('Confetti').getByRole('switch', { name: 'On' }));
    // The whole record's own pages stand above its components'.
    const pages = screen.getAllByRole('combobox', { name: 'Pages' })[0];
    fireEvent.change(pages, { target: { value: '/about' } });
    fireEvent.keyDown(pages, { key: 'Enter' });
    press('Save draft');
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(asked[0]).toMatchObject({ id: 'o1', expected_version: 2 });
    expect(inputOf(asked)).toMatchObject({
      pages: ['/about'],
      components: [expect.objectContaining({ id: 'comp-strip-1', enabled: false }), expect.objectContaining({ id: 'comp-confetti', enabled: true })],
    });
  });

  it('is offered by what it is for: decoration, branding and what can be used', async () => {
    openSaved([], 'placement');
    await ready();
    press('Add a component');
    const picker = within(await screen.findByRole('dialog'));
    for (const group of ['Decoration', 'Branding', 'Interactive']) expect(picker.getByText(group)).toBeInTheDocument();
    expect(picker.queryByText('Promotion')).not.toBeInTheDocument();
    expect(picker.getByText('The website’s accent and page colours while the occasion lasts.')).toBeInTheDocument();
  });

  it('takes the website’s colours in both themes', async () => {
    const asked: Asked = [];
    openSaved([update(asked)], 'content', { components: [makeOccasionComponent({ id: 'comp-theme', type: 'THEME_OVERRIDE', placement: 'OVERLAY', values: apiValues({ light_primary: '#B45309', dark_primary: '#F59E0B' }) })] });
    await ready();
    fireEvent.change(screen.getByRole('textbox', { name: /Accent in the light theme/ }), { target: { value: '#F82C2E' } });
    press('Save draft');
    await waitFor(() => expect(asked).toHaveLength(1));
    const [theme] = inputOf(asked).components as { values: Record<string, unknown> }[];
    expect(theme.values).toEqual({ light_primary: '#F82C2E', dark_primary: '#F59E0B' });
    expect(theme).not.toHaveProperty('frequency');
  });

  it('asks nothing about conversions', async () => {
    openSaved([], 'rules', { components: [makeOccasionComponent({ type: 'OCCASION_CTA', placement: 'FLOATING', values: apiValues({ cta_label: 'Go', cta_url: '/' }) })] });
    await ready();
    expect(await screen.findByTestId('component-rules-0')).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: /converted/ })).not.toBeInTheDocument();
  });
});

describe('when it shows', () => {
  it('cannot simply come back every year when its date moves', async () => {
    openSaved([], 'schedule');
    await ready();
    const annual = screen.getByRole('radio', { name: /Every year/ });
    expect(annual).toBeDisabled();
    expect(screen.getByText('The date of this occasion moves every year. Give the dates of each year.')).toBeInTheDocument();
  });

  it('comes back on the same dates when it does not', async () => {
    const asked: Asked = [];
    openSaved([update(asked)], 'schedule', { occasion_type: 'CHRISTMAS', recurrence: 'NONE', windows: [], starts_at: '2026-12-23T18:30:00.000Z', ends_at: '2026-12-26T18:30:00.000Z' });
    await ready();
    fireEvent.click(screen.getByRole('radio', { name: /Every year/ }));
    press('Save draft');
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(inputOf(asked)).toMatchObject({ recurrence: 'ANNUAL', starts_at: '2026-12-23T18:30:00.000Z', ends_at: '2026-12-26T18:30:00.000Z', windows: [] });
  });

  it('turns one window into the first year’s, and takes the years one by one', async () => {
    const asked: Asked = [];
    openSaved([update(asked)], 'schedule', { recurrence: 'NONE', windows: [], starts_at: '2027-10-28T18:30:00.000Z', ends_at: '2027-10-30T18:30:00.000Z' });
    await ready();
    fireEvent.click(screen.getByRole('radio', { name: /Dates of each year/ }));
    press('Add a year');
    fireEvent.change(screen.getByLabelText('Starts (2)'), { target: { value: at(2028, 10, 16) } });
    fireEvent.change(screen.getByLabelText('Ends (2)'), { target: { value: at(2028, 10, 18) } });
    press('Save draft');
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(inputOf(asked)).toMatchObject({
      recurrence: 'CUSTOM',
      starts_at: null,
      ends_at: null,
      windows: [
        { starts_at: '2027-10-28T18:30:00.000Z', ends_at: '2027-10-30T18:30:00.000Z' },
        { starts_at: '2028-10-15T18:30:00.000Z', ends_at: '2028-10-17T18:30:00.000Z' },
      ],
    });
    fireEvent.click(screen.getByRole('radio', { name: /Once/ }));
    expect(screen.queryByTestId('window-0')).not.toBeInTheDocument();
    // Coming back, the years are still there.
    fireEvent.click(screen.getByRole('radio', { name: /Dates of each year/ }));
    expect(screen.getByTestId('window-1')).toBeInTheDocument();
  });

  it('starts an empty year when there was no window, and says what each misses', async () => {
    openSaved([], 'schedule', { occasion_type: 'CHRISTMAS', recurrence: 'NONE', windows: [] });
    await ready();
    fireEvent.click(screen.getByRole('radio', { name: /Dates of each year/ }));
    press('Next');
    expect(await screen.findAllByText('This is needed.')).toHaveLength(2);
    press('Remove year 1');
    press('Next');
    expect(await screen.findByText('Give the dates of at least one year.')).toBeInTheDocument();
  });

  it('says when an occasion became one whose date moves', async () => {
    openSaved([], 'schedule', { occasion_type: 'DIWALI', recurrence: 'ANNUAL', windows: [], starts_at: '2027-10-28T18:30:00.000Z', ends_at: '2027-10-30T18:30:00.000Z' });
    await ready();
    press('Save draft');
    expect(await screen.findAllByText('The date of this occasion moves every year. Give the dates of each year.')).toHaveLength(2);
  });
});

describe('publishing it', () => {
  it('shows every window it has, what it meets, and goes live accepted', async () => {
    const publishes: Asked = [];
    openSaved(
      [
        update(),
        refuse(PUBLISH_WEBSITE_OCCASION, 'x', { code: 'CONFLICTS', conflicts: [makeConflict({ winner: 'OTHER' })] }),
        answer(PUBLISH_WEBSITE_OCCASION, { record: makeOccasion({ status: 'SCHEDULED', version: 3, live_version: 3 }) }, publishes),
        validation(),
      ],
      'review',
    );
    const step = within(await screen.findByTestId('campaign-step-review'));
    expect(step.getByText('Diwali')).toBeInTheDocument();
    expect(step.getByText('29 Oct 2027 · 00:00 to 31 Oct 2027 · 00:00')).toBeInTheDocument();
    expect(step.getByText('Greeting strip: Above the header')).toBeInTheDocument();
    press('Save and publish');
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Publish anyway' }));
    await waitFor(() => expect(whereabouts()).toBe('/occasions/website/o1'));
    expect(publishes).toEqual([{ id: 'o1', expected_version: 3, accept_conflicts: true }]);
  });

  it('has no dates to show before there are any', async () => {
    openSaved([validation()], 'review', { occasion_type: 'OLD_TYPE', recurrence: 'NONE', windows: [] });
    const step = within(await screen.findByTestId('campaign-step-review'));
    expect(step.getAllByText('—').length).toBeGreaterThanOrEqual(2);
  });

  it('is drawn in the preview as an occasion', async () => {
    const asked: Asked = [];
    openSaved([], 'basics', {}, asked);
    await ready();
    await waitFor(() => expect(asked.length).toBeGreaterThan(0));
    expect((asked.at(-1) as { input: Record<string, unknown> }).input).toMatchObject({ occasion_id: 'o1', occasion: { name: 'Diwali lights' }, campaign_ids: [] });
  });
});
