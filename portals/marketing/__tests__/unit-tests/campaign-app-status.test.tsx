import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { base as baseOf, confirm, onStep, press, SLOW, toContent as toContentOf, type } from '../app-campaign-testkit';
import { renderCampaigns, whereabouts } from '../campaign-testkit';
import { launchCampaignMock } from '../mocks';
import { makeStatus, makeStatusSource, saveAppCampaignMock, statusCampaignMock, uploadSettingsMock, VIDEO } from '../mocks/app-campaigns.mock';

// The dialog that uploads is the media picker's to test; what a file is, and how big it may be, stays its own.
vi.mock('@duncit/media-picker', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/media-picker')>()),
  default: ({ open, title, folder, surface, orientation, onPicked, onClose }: { open: boolean; title: string; folder: string; surface: string; orientation: string; onPicked: (url: string) => void; onClose: () => void }) =>
    open ? (
      <div role="dialog" aria-label={title} data-folder={folder} data-surface={surface} data-orientation={orientation}>
        {['https://cdn.duncit.com/status/pick.jpg', 'https://cdn.duncit.com/status/pick.mp4', 'data:image/png;base64,AAAA'].map((url) => (
          <button key={url} type="button" onClick={() => onPicked(url)}>
            {url}
          </button>
        ))}
        <button type="button" onClick={onClose}>
          close-picker
        </button>
      </div>
    ) : null,
}));
const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));

import StatusWizardPage from '../../src/pages/campaigns/app/status/StatusWizardPage';

const NEW = '/campaigns/app/status/new';
const EDIT = '/campaigns/app/status/:id/edit';
const PICKED_PICTURE = 'https://cdn.duncit.com/status/pick.jpg';
const PICKED_VIDEO = 'https://cdn.duncit.com/status/pick.mp4';

const base = (): MockedResponse[] => [...baseOf(), uploadSettingsMock()];
const renderNew = (mocks: MockedResponse[] = base(), entry = NEW) => renderCampaigns(<StatusWizardPage />, { mocks, entry, path: NEW });
const renderEdit = (mocks: MockedResponse[], step = 'review') => renderCampaigns(<StatusWizardPage />, { mocks, entry: `/campaigns/app/status/c1/edit?step=${step}`, path: EDIT });

const toContent = () => toContentOf('Diwali status');
const phone = () => screen.getByRole('region', { name: 'The status on a phone' });
const pick = (url: string) => {
  press(/Choose image or video|Replace media/);
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Custom status media' })).getByRole('button', { name: url }));
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('what a status shows', () => {
  it('needs an image or a video, and a link that goes somewhere', async () => {
    renderNew();
    await toContent();
    type('Tap-through link', 'http://duncit.com');
    press('Next');
    expect(await screen.findByText('Add an image or a video')).toHaveAttribute('role', 'alert');
    expect(screen.getByText('Use an https:// link or an in-app path like /pod-ideas')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choose image or video' })).toHaveFocus();
    expect(await onStep('content')).toBeInTheDocument();
  });

  it('is a file that was uploaded, as big as it may be', async () => {
    renderNew();
    await toContent();
    expect(await screen.findByText('Image up to 8 MB, video up to 45 MB')).toBeInTheDocument();
    pick('data:image/png;base64,AAAA');
    expect(await screen.findByText('The media has to be an uploaded http(s) link')).toBeInTheDocument();
    pick(PICKED_PICTURE);
    await waitFor(() => expect(screen.queryByText('The media has to be an uploaded http(s) link')).not.toBeInTheDocument());
  });

  it('is picked where a status of its own is, and what it is comes from the file', async () => {
    renderNew();
    await toContent();
    expect(phone()).toHaveTextContent('The picture or video shows here.');
    press('Choose image or video');
    const dialog = screen.getByRole('dialog', { name: 'Custom status media' });
    expect(dialog).toHaveAttribute('data-folder', '/official-status');
    expect(dialog).toHaveAttribute('data-surface', 'PORTALS');
    expect(dialog).toHaveAttribute('data-orientation', 'portrait');
    fireEvent.click(within(dialog).getByRole('button', { name: 'close-picker' }));
    expect(screen.queryByRole('dialog', { name: 'Custom status media' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('status-media-name')).not.toBeInTheDocument();

    pick(PICKED_VIDEO);
    expect(screen.queryByRole('dialog', { name: 'Custom status media' })).not.toBeInTheDocument();
    expect(screen.getByTestId('status-media-name')).toHaveTextContent('Video · pick.mp4');
    const video = within(phone()).getByLabelText('The video as people see it');
    expect(video).toHaveAttribute('src', PICKED_VIDEO);
    expect(video.querySelector('track')).toHaveAttribute('kind', 'captions');

    pick(PICKED_PICTURE);
    expect(screen.getByTestId('status-media-name')).toHaveTextContent('Image · pick.jpg');
    expect(within(phone()).getByRole('img', { name: 'The picture as people see it' })).toHaveAttribute('src', PICKED_PICTURE);
    expect(within(phone()).queryByLabelText('The video as people see it')).not.toBeInTheDocument();
  });

  it('is seen on a phone with its words and its link', async () => {
    renderNew();
    await toContent();
    expect(phone()).not.toHaveTextContent('See more');
    type('Caption', 'Happy Diwali');
    type('Tap-through link', '/pod-ideas');
    expect(phone()).toHaveTextContent('Happy Diwali');
    expect(phone()).toHaveTextContent('See more');
    expect(screen.getByText(/The link is tracked/)).toHaveTextContent('utm_source=app_status&utm_medium=campaign');
  });

  it('can be kept half written', async () => {
    const saved = vi.fn();
    renderNew([...base(), saveAppCampaignMock(undefined, { onRequest: saved })]);
    await toContent();
    press('Save as draft');
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Draft saved.'));
    expect(saved).toHaveBeenCalledWith({ input: expect.objectContaining({ channel: 'STATUS', status: { media_url: '', media_type: 'IMAGE', caption: '', link_url: '' }, schedule: { when: 'DRAFT' } }) });
  });
});

describe('a new status campaign', () => {
  it('goes from an audience to a name to its slide to a last look, and on air until somebody ends it', async () => {
    const saved = vi.fn();
    const launched = vi.fn();
    renderNew([...base(), saveAppCampaignMock(undefined, { onRequest: saved }), launchCampaignMock(undefined, { onRequest: launched })]);
    await toContent();
    pick(PICKED_VIDEO);
    type('Caption', 'Happy Diwali');
    press('Next');
    await onStep('review');

    const rows = screen.getByTestId('review-rows');
    expect(rows).toHaveTextContent('Campaign nameDiwali status');
    expect(rows).toHaveTextContent('Shown onMobile website, Android app, iOS app');
    expect(rows).toHaveTextContent('MediaVideo');
    expect(rows).toHaveTextContent('CaptionHappy Diwali');
    expect(rows).toHaveTextContent('Tap-through link—');
    expect(screen.getByTestId('review-estimates')).not.toHaveTextContent('Time to send');
    expect(phone()).toHaveTextContent('Happy Diwali');
    expect(await screen.findByRole('radio', { name: 'After 7 days' })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: 'When somebody ends it' }));

    expect(screen.getByRole('radiogroup', { name: 'When to show it' })).toBeInTheDocument();
    press('Show now');
    expect(await screen.findByRole('dialog', { name: 'Show to 600 people?' })).toHaveTextContent('“Diwali status” goes on air now for 600 people.');
    await confirm('Show now');
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/app/status/c7'));
    expect(saved).toHaveBeenCalledWith({
      input: {
        channel: 'STATUS',
        name: 'Diwali status',
        description: '',
        audience: { kind: 'ALL_USERS', exclude_list_ids: [] },
        devices: ['WEB', 'ANDROID', 'IOS'],
        ignore_quiet: false,
        schedule: { when: 'DRAFT' },
        ends_at: null,
        open_ended: true,
        status: { media_url: PICKED_VIDEO, media_type: 'VIDEO', caption: 'Happy Diwali', link_url: '' },
      },
    });
    expect(launched).toHaveBeenCalledWith({ channel: 'STATUS', id: 'c7', schedule: { when: 'NOW' } });
  });

  it('says why it could not be kept', async () => {
    renderNew([...base(), saveAppCampaignMock(undefined, { failWith: 'Add the picture or video' })]);
    await toContent();
    press('Save as draft');
    expect(await screen.findByText('Add the picture or video')).toBeInTheDocument();
    expect(toasts.notifySuccess).not.toHaveBeenCalled();
  });
});

describe('a stored status campaign', () => {
  it('opens as it was written, and saves over itself', async () => {
    const saved = vi.fn();
    renderEdit([...base(), statusCampaignMock(makeStatusSource({}, { open_ended: true })), saveAppCampaignMock(undefined, { onRequest: saved })], 'content');
    expect(await screen.findByRole('heading', { name: 'Edit Diwali status' })).toBeInTheDocument();
    expect(screen.getByTestId('status-media-name')).toHaveTextContent('Video · diwali.mp4');
    expect(screen.getByRole('button', { name: 'Replace media' })).toBeInTheDocument();
    expect(within(phone()).getByLabelText('The video as people see it')).toHaveAttribute('src', VIDEO);
    expect(screen.getByRole('textbox', { name: 'Caption' })).toHaveValue('Happy Diwali');
    press('Save as draft');
    await waitFor(() => expect(saved).toHaveBeenCalledWith({ input: expect.objectContaining({ id: 'c1', open_ended: true, devices: ['ANDROID', 'IOS'], status: makeStatus() }) }));
  });

  it('cannot be changed once it has ended', async () => {
    renderEdit([...base(), statusCampaignMock(makeStatusSource({ state: 'ENDED' }))]);
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/app/status/c1'));
  });

  it('that cannot be read says so', async () => {
    renderEdit([...base(), statusCampaignMock(undefined, { failWith: 'That campaign does not exist' })]);
    expect(await screen.findByText('That campaign does not exist')).toBeInTheDocument();
  });
});

describe('a copy of a status campaign', () => {
  it('is a new one, named as a copy and written the same', async () => {
    const saved = vi.fn();
    renderNew([...base(), statusCampaignMock(makeStatusSource({ state: 'ENDED' }, { ends_at: '2026-11-01T04:30:00.000Z' })), saveAppCampaignMock(undefined, { onRequest: saved })], `${NEW}?from=c1`);
    await screen.findByTestId('check-sentence', undefined, SLOW);
    press('Next');
    await onStep('details');
    press('Next');
    await onStep('content');
    press('Save as draft');
    await waitFor(() => expect(saved).toHaveBeenCalled());
    const { input } = saved.mock.calls[0][0] as { input: Record<string, unknown> };
    expect(input).toMatchObject({ name: 'Copy of Diwali status', status: makeStatus(), ends_at: null, open_ended: false });
    expect(input).not.toHaveProperty('id');
  });
});
