import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderCampaigns } from '../campaign-testkit';
import { ADS_SITE, combineMock, draftMock, MAIN_SITE, PREVIEW_ORIGIN, previewMock, refuse, sitesMock, makeCampaign, makeCampaignComponent, apiValues } from '../mocks/website-experience.mock';
import { EXPERIENCE_DRAFT, EXPERIENCE_PREVIEW } from '../../src/pages/website-experience/queries';
import PreviewPanel, { type DraftPart } from '../../src/pages/website-experience/preview/PreviewPanel';
import PreviewTab from '../../src/pages/website-experience/detail/PreviewTab';
import { ANSWER_MS } from '../../src/pages/website-experience/preview/useSiteFrame';
import { DRAFT_DEBOUNCE_MS } from '../../src/pages/website-experience/preview/usePreviewDraft';
import { RENEW_BEFORE_MS } from '../../src/pages/website-experience/preview/usePreviewLink';
import { CAMPAIGN_SYSTEM } from '../../src/pages/website-campaigns/system';

/** The live preview: the real website in a frame, the unsaved work sent to it, and what it says back. */

type Asked = Record<string, unknown>[];
const inputs = (asked: Asked) => asked.map(({ input }) => input as Record<string, unknown>);

interface Setup {
  draft?: DraftPart | null;
  recordId?: string;
  ownPage?: { path: string; label: string } | null;
  mocks?: MockedResponse[];
  sites?: (typeof MAIN_SITE)[];
}

const NAMES = { 'comp-bar-1': 'Announcement bar', 'comp-pop-1': 'Promotional popup' };

/** A panel whose draft can be typed into. */
function Harness({ draft = null, recordId, ownPage = null, sites = [MAIN_SITE, ADS_SITE] }: Readonly<Setup>) {
  const [name, setName] = useState('');
  const part = draft && { ...draft, campaign: { ...draft.campaign, name } };
  return (
    <>
      <input aria-label="Campaign name" value={name} onChange={(event) => setName(event.target.value)} />
      <PreviewPanel kind="CAMPAIGN" sites={sites} recordId={recordId} draft={part} ownPage={ownPage} names={NAMES} />
    </>
  );
}

const open = ({ mocks, ...setup }: Setup = {}, linkAsked: Asked = [], draftAsked: Asked = []) =>
  renderCampaigns(<Harness {...setup} />, { mocks: mocks ?? [previewMock(linkAsked), draftMock(draftAsked), combineMock()] });

const frames = async () => (await screen.findAllByTestId('preview-frame')) as HTMLIFrameElement[];
const frame = async () => (await frames())[0];

/** Says something as the website in the frame would. */
const say = (from: HTMLIFrameElement, data: Record<string, unknown>, origin = PREVIEW_ORIGIN, source: Window | null = from.contentWindow) =>
  act(() => {
    globalThis.dispatchEvent(new MessageEvent('message', { origin, source, data: { source: 'duncit-wx-site', ...data } }));
  });

/** Everything the console posts to a frame. */
const posted = (to: HTMLIFrameElement) => {
  const spy = vi.spyOn(to.contentWindow as Window, 'postMessage').mockImplementation(() => undefined);
  return {
    of: (type: string) => spy.mock.calls.filter(([message]) => (message as { type: string }).type === type),
    all: () => spy.mock.calls,
  };
};

const STATE = {
  type: 'state',
  rendered: [{ component_id: 'comp-bar-1', type: 'ANNOUNCEMENT_BAR', placement: 'TOP_BAR' }],
  hidden: [
    { component_id: 'comp-pop-1', reason: 'WAITING_TRIGGER' },
    { component_id: 'other', reason: 'GROUP' },
  ],
  errors: [{ component_id: 'comp-bar-1', message: 'No picture' }],
};

beforeEach(() => vi.useRealTimers());
afterEach(() => vi.restoreAllMocks());

describe('the frame', () => {
  it('opens the real website on the preview link, for this record and what is live', async () => {
    const linkAsked: Asked = [];
    open({ recordId: 'c1' }, linkAsked);
    const iframe = await frame();
    expect(iframe).toHaveAttribute('src', `${PREVIEW_ORIGIN}/?wx_preview=token-1`);
    // It may run and keep its own storage, and may not move the console or open windows.
    expect(iframe.getAttribute('sandbox')?.split(' ')).toEqual(['allow-scripts', 'allow-same-origin', 'allow-forms']);
    expect(iframe).toHaveAccessibleName('Preview of the website');
    expect(inputs(linkAsked)[0]).toEqual({ site: 'MAIN', path: '/', campaign_ids: ['c1'], occasion_ids: [], include_active: true });
    expect(screen.getByRole('link', { name: 'Open in a new tab' })).toHaveAttribute('href', iframe.getAttribute('src'));
  });

  it('is sent the theme and the mode once the website says it is ready, and to that website alone', async () => {
    open();
    const iframe = await frame();
    const sent = posted(iframe);
    expect(sent.all()).toEqual([]);
    say(iframe, { type: 'ready' });
    expect(sent.of('mode')).toEqual([[{ source: 'duncit-wx-portal', type: 'mode', mode: 'ENABLED' }, PREVIEW_ORIGIN]]);
    expect(sent.of('theme')).toEqual([[{ source: 'duncit-wx-portal', type: 'theme', theme: 'light' }, PREVIEW_ORIGIN]]);
    // Nothing unsaved: the page draws what it was opened with.
    expect(sent.of('config')).toEqual([]);
  });

  it.each([
    ['another origin', 'https://evil.example', undefined],
    ['another window', PREVIEW_ORIGIN, null],
  ])('does not listen to %s', async (_who, origin, source) => {
    open();
    const iframe = await frame();
    const sent = posted(iframe);
    // The console's own window is not the frame's.
    const from = source === undefined ? iframe.contentWindow : iframe.ownerDocument.defaultView;
    say(iframe, { type: 'ready' }, origin, from);
    say(iframe, STATE, origin, from);
    expect(sent.all()).toEqual([]);
    expect(screen.getByText('0 drawn, 0 not drawn')).toBeInTheDocument();
  });

  it('is sent everything again when the page was opened again', async () => {
    open();
    const iframe = await frame();
    const sent = posted(iframe);
    say(iframe, { type: 'ready' });
    say(iframe, { type: 'ready' });
    expect(sent.of('mode')).toHaveLength(2);
  });

  it('says when the website does not answer', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    open();
    const iframe = await frame();
    expect(screen.getByLabelText('Opening the website')).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(ANSWER_MS + 10));
    expect(screen.getByText(/The website has not answered/)).toBeInTheDocument();
    say(iframe, { type: 'ready' });
    expect(screen.queryByText(/The website has not answered/)).not.toBeInTheDocument();
  });

  it('opens a new link a minute before the one it has runs out', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    open({ mocks: [previewMock([], RENEW_BEFORE_MS + 30_000), draftMock(), combineMock()] });
    expect(await frame()).toHaveAttribute('src', expect.stringContaining('token-1'));
    await act(() => vi.advanceTimersByTimeAsync(30_100));
    await waitFor(async () => expect(await frame()).toHaveAttribute('src', expect.stringContaining('token-2')));
  });

  it('says why there is no link', async () => {
    open({ mocks: [refuse(EXPERIENCE_PREVIEW, 'Access denied'), draftMock(), combineMock()] });
    expect(await screen.findByText('Access denied')).toBeInTheDocument();
    expect(screen.queryByTestId('preview-frame')).not.toBeInTheDocument();
  });

  it('waits for the websites before it asks for a link', async () => {
    const linkAsked: Asked = [];
    open({ sites: [] }, linkAsked);
    expect(await screen.findByTestId('preview-loading')).toBeInTheDocument();
    expect(linkAsked).toEqual([]);
  });
});

describe('unsaved work', () => {
  const draft: DraftPart = { campaign: { name: '' }, campaign_id: 'c1' };

  it('is asked for once typing has settled, and drawn on the page that is open', async () => {
    const draftAsked: Asked = [];
    open({ draft, recordId: 'c1' }, [], draftAsked);
    const iframe = await frame();
    const sent = posted(iframe);
    say(iframe, { type: 'ready' });
    await waitFor(() => expect(sent.of('config')).toHaveLength(1));
    expect(sent.of('config')[0]).toEqual([{ source: 'duncit-wx-portal', type: 'config', config: { v: 1, items: [] } }, PREVIEW_ORIGIN]);
    const before = draftAsked.length;
    const input = screen.getByLabelText('Campaign name');
    for (const text of ['D', 'Di', 'Diw', 'Diwali']) fireEvent.change(input, { target: { value: text } });
    await waitFor(() => expect(draftAsked).toHaveLength(before + 1));
    expect(inputs(draftAsked).at(-1)).toEqual({ site: 'MAIN', path: '/', campaign_ids: [], occasion_ids: [], include_active: true, campaign: { name: 'Diwali' }, campaign_id: 'c1' });
    await waitFor(() => expect(sent.of('config')).toHaveLength(2));
  });

  it('drops an answer that a newer change has overtaken', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const late = { ...draftMock([], { v: 1, items: ['older'] }), maxUsageCount: 1, delay: 2000 };
    open({ draft, mocks: [previewMock(), late, draftMock([], { v: 1, items: ['newer'] }), combineMock()] });
    const iframe = await frame();
    const sent = posted(iframe);
    say(iframe, { type: 'ready' });
    fireEvent.change(screen.getByLabelText('Campaign name'), { target: { value: 'Diwali' } });
    await act(() => vi.advanceTimersByTimeAsync(DRAFT_DEBOUNCE_MS + 10));
    await act(() => vi.advanceTimersByTimeAsync(50));
    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(sent.of('config').map(([message]) => (message as { config: unknown }).config)).toEqual([{ v: 1, items: ['newer'] }]);
  });

  it('keeps the last drawing and says why a change is not drawn', async () => {
    open({ draft, mocks: [previewMock(), refuse(EXPERIENCE_DRAFT, 'A link holds no spaces.'), combineMock()] });
    expect(await screen.findByText('The newest change is not drawn: A link holds no spaces.')).toBeInTheDocument();
    expect(await frame()).toBeInTheDocument();
  });
});

describe('the controls', () => {
  const pick = async (label: string, option: string) => {
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: label }));
    fireEvent.click(await screen.findByRole('option', { name: option }));
  };

  it('open another website and another page of it', async () => {
    const linkAsked: Asked = [];
    open({ ownPage: { path: '/campaign/diwali', label: 'Its own page' } }, linkAsked);
    await frame();
    await pick('Page', 'About');
    await waitFor(() => expect(inputs(linkAsked).at(-1)).toMatchObject({ site: 'MAIN', path: '/about' }));
    await pick('Page', 'Its own page');
    await waitFor(() => expect(inputs(linkAsked).at(-1)).toMatchObject({ path: '/campaign/diwali' }));
    // The other website has no such page: its first one opens.
    await pick('Page', 'About');
    await pick('Website', 'Duncit Ads');
    await waitFor(() => expect(inputs(linkAsked).at(-1)).toMatchObject({ site: 'ADS', path: '/' }));
    // A pattern stands for many pages, so none of them is offered.
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Page' }));
    expect((await screen.findAllByRole('option')).map((one) => one.textContent)).toEqual(['Home', 'Its own page']);
  });

  it('draw the website on a screen of any size, smaller when there is no room', async () => {
    open();
    const iframe = await frame();
    // The stand-in gives 800 pixels of room to a 1280 pixel screen.
    expect(iframe).toHaveStyle({ width: '1280px', transform: 'scale(0.625)' });
    fireEvent.click(screen.getByRole('button', { name: 'Phone' }));
    expect(iframe).toHaveStyle({ width: '390px', transform: 'scale(1)' });
    fireEvent.click(screen.getByRole('button', { name: 'Tablet' }));
    expect(iframe).toHaveStyle({ width: '820px' });
    fireEvent.click(screen.getByRole('button', { name: 'Custom size' }));
    fireEvent.change(screen.getByLabelText('Width'), { target: { value: '500' } });
    fireEvent.change(screen.getByLabelText('Height'), { target: { value: '600' } });
    expect(iframe).toHaveStyle({ width: '500px', height: '600px' });
    // Pressing the size that is on does not leave the screen without one.
    fireEvent.click(screen.getByRole('button', { name: 'Custom size' }));
    expect(iframe).toHaveStyle({ width: '500px' });
  });

  it('switch the theme, and between the website as it is and with the changes', async () => {
    open();
    const iframe = await frame();
    const sent = posted(iframe);
    say(iframe, { type: 'ready' });
    fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
    expect(sent.of('theme').at(-1)?.[0]).toMatchObject({ theme: 'dark' });
    fireEvent.click(screen.getByRole('button', { name: 'The website as it is' }));
    expect(sent.of('mode').at(-1)?.[0]).toMatchObject({ mode: 'ORIGINAL' });
    // Pressing what is on already leaves it on.
    fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
    fireEvent.click(screen.getByRole('button', { name: 'The website as it is' }));
    expect(screen.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'The website as it is' })).toHaveAttribute('aria-pressed', 'true');
    expect(sent.of('mode')).toHaveLength(2);
    expect(sent.of('theme')).toHaveLength(2);
  });

  it('put before and after side by side, each with its own mode', async () => {
    open();
    await frame();
    fireEvent.click(screen.getByRole('button', { name: 'Before and after' }));
    const [before, after] = await frames();
    const [sentBefore, sentAfter] = [posted(before), posted(after)];
    say(before, { type: 'ready' });
    say(after, { type: 'ready' });
    expect(sentBefore.of('mode')[0][0]).toMatchObject({ mode: 'ORIGINAL' });
    expect(sentAfter.of('mode')[0][0]).toMatchObject({ mode: 'ENABLED' });
    expect(before).toHaveAccessibleName('The website as it is');
    expect(after).toHaveAccessibleName('With the changes');
  });

  it('make something happen, for everything or for one component', async () => {
    open();
    const iframe = await frame();
    const sent = posted(iframe);
    say(iframe, { type: 'ready' });
    const group = within(screen.getByRole('group', { name: 'Make something happen' }));
    for (const [name, event] of [
      ['Trigger', 'TRIGGER'],
      ['Scroll', 'SCROLL'],
      ['Pointer leaves', 'EXIT_INTENT'],
      ['Close', 'DISMISS'],
      ['Countdown ends', 'COUNTDOWN_END'],
      ['Start over', 'RESET'],
    ]) {
      fireEvent.click(group.getByRole('button', { name }));
      expect(sent.of('simulate').at(-1)?.[0]).toEqual({ source: 'duncit-wx-portal', type: 'simulate', event });
    }
    await pick('On', 'Promotional popup');
    fireEvent.click(group.getByRole('button', { name: 'Trigger' }));
    expect(sent.of('simulate').at(-1)?.[0]).toEqual({ source: 'duncit-wx-portal', type: 'simulate', event: 'TRIGGER', component_id: 'comp-pop-1' });
  });

  it('ask nothing of a page that is not ready, and do not ask it later', async () => {
    open();
    const iframe = await frame();
    const sent = posted(iframe);
    const group = within(screen.getByRole('group', { name: 'Make something happen' }));
    fireEvent.click(group.getByRole('button', { name: 'Trigger' }));
    say(iframe, { type: 'ready' });
    expect(sent.of('simulate')).toEqual([]);
    fireEvent.click(group.getByRole('button', { name: 'Scroll' }));
    say(iframe, { type: 'ready' });
    expect(sent.of('simulate')).toHaveLength(1);
  });

  it('combine it with other records, and leave out what is live', async () => {
    const linkAsked: Asked = [];
    open({ recordId: 'c1' }, linkAsked);
    await frame();
    fireEvent.click(screen.getByRole('switch', { name: 'Show with what is live' }));
    await waitFor(() => expect(inputs(linkAsked).at(-1)).toMatchObject({ include_active: false }));
    const campaigns = screen.getByRole('combobox', { name: 'Together with campaigns' });
    await waitFor(() => {
      fireEvent.mouseDown(campaigns);
      expect(screen.getByRole('option', { name: 'Referral bar' })).toBeInTheDocument();
    });
    // The record itself is there already.
    expect(screen.queryByRole('option', { name: 'Diwali offer' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: 'Referral bar' }));
    await waitFor(() => expect(inputs(linkAsked).at(-1)).toMatchObject({ campaign_ids: ['c1', 'c9'] }));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Together with occasions' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Holi colours' }));
    await waitFor(() => expect(inputs(linkAsked).at(-1)).toMatchObject({ occasion_ids: ['o9'] }));
  });

  it('open the page again, and the whole screen', async () => {
    open();
    expect(await frame()).toHaveAttribute('src', expect.stringContaining('token-1'));
    fireEvent.click(screen.getByRole('button', { name: 'Open the page again' }));
    await waitFor(async () => expect(await frame()).toHaveAttribute('src', expect.stringContaining('token-2')));
    fireEvent.click(screen.getByRole('button', { name: 'Full screen' }));
    const dialog = await screen.findByRole('dialog', { name: 'Preview' });
    expect(within(dialog).getByTestId('preview-frame')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Leave full screen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Full screen' }));
    fireEvent.keyDown(await screen.findByRole('dialog', { name: 'Preview' }), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('what the page drew', () => {
  it('is listed with its place, what was left out with its reason, and what broke', async () => {
    open();
    const iframe = await frame();
    const sent = posted(iframe);
    say(iframe, { type: 'ready' });
    say(iframe, STATE);
    const report = within(screen.getByTestId('preview-report'));
    expect(report.getByText('1 drawn, 2 not drawn')).toBeInTheDocument();
    expect(report.getByText('Above the header')).toBeInTheDocument();
    expect(report.getByText('Waiting for its moment')).toBeInTheDocument();
    expect(report.getByText('Something else has the place')).toBeInTheDocument();
    // One of another record, which this one has no name for.
    expect(report.getByText('Another component')).toBeInTheDocument();
    expect(report.getByText('No picture')).toBeInTheDocument();
    fireEvent.click(report.getByRole('button', { name: 'Show Announcement bar' }));
    expect(sent.of('highlight')).toEqual([[{ source: 'duncit-wx-portal', type: 'highlight', component_id: 'comp-bar-1' }, PREVIEW_ORIGIN]]);
    // Pressed again, it is shown again.
    fireEvent.click(report.getByRole('button', { name: 'Show Announcement bar' }));
    expect(sent.of('highlight')).toHaveLength(2);
  });

  it('names a component of another record by its type, and a reason it does not know as it is', async () => {
    open();
    const iframe = await frame();
    say(iframe, { type: 'state', rendered: [{ component_id: 'x', type: 'CONFETTI', placement: 'OVERLAY' }], hidden: [{ component_id: 'comp-pop-1', reason: 'NEW_REASON' }], errors: [] });
    expect(screen.getByText('Confetti')).toBeInTheDocument();
    expect(screen.getByText('NEW_REASON')).toBeInTheDocument();
  });
});

describe('a saved record’s preview', () => {
  it('opens the websites it is on, its own page among the pages', async () => {
    const linkAsked: Asked = [];
    const campaign = makeCampaign({ sites: ['ADS'], components: [makeCampaignComponent({ id: 'comp-page-1', type: 'LANDING_PAGE', placement: 'PAGE', values: apiValues({ page_slug: 'diwali', heading: 'Hi' }) })] });
    renderCampaigns(<PreviewTab system={CAMPAIGN_SYSTEM} record={campaign} pagePrefix="/campaign/" />, { mocks: [sitesMock(), previewMock(linkAsked), combineMock()] });
    expect(await frame()).toBeInTheDocument();
    expect(inputs(linkAsked).at(-1)).toMatchObject({ site: 'ADS', campaign_ids: ['c1'] });
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Page' }));
    expect((await screen.findAllByRole('option')).map((one) => one.textContent)).toEqual(['Home', 'Its own page']);
  });

  it('opens any website while it is on none', async () => {
    const linkAsked: Asked = [];
    renderCampaigns(<PreviewTab system={CAMPAIGN_SYSTEM} record={makeCampaign({ sites: [] })} pagePrefix="/campaign/" />, { mocks: [sitesMock(), previewMock(linkAsked), combineMock()] });
    await frame();
    expect(inputs(linkAsked).at(-1)).toMatchObject({ site: 'MAIN' });
  });
});
