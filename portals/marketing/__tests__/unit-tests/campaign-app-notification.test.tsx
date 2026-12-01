import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { base, confirm, device, everybody, onStep, pickAudience, press, SLOW, toContent as toContentOf, type } from '../app-campaign-testkit';
import { renderCampaigns, settled, whereabouts } from '../campaign-testkit';
import { audienceCheckMock, campaignSettingsMock, launchCampaignMock, makeAudienceCheck, makeCampaign, makeCampaignSettings } from '../mocks';
import { makeNotification, makeNotificationSource, notificationCampaignMock, PICTURE, saveAppCampaignMock, sendAppTestMock } from '../mocks/app-campaigns.mock';
import { UPLOADED } from '../mocks/picture-field.mock';

vi.mock('@duncit/media-picker', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/media-picker')>()),
  SingleImageUploadField: (await import('../mocks/picture-field.mock')).PictureFieldStub,
}));
const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));

import NotificationWizardPage from '../../src/pages/campaigns/app/notification/NotificationWizardPage';

const NEW = '/campaigns/app/notifications/new';
const EDIT = '/campaigns/app/notifications/:id/edit';

/** 912 of 1,284 have an account. */
const some = makeAudienceCheck({ accounts: 912, no_account: 372, skips: [{ reason: 'NO_ACCOUNT', count: 372 }], push: [{ device: 'WEB', count: 400 }], without_push: 512 });

const renderNew = (mocks: MockedResponse[] = base(), entry = NEW) => renderCampaigns(<NotificationWizardPage />, { mocks, entry, path: NEW });
const renderEdit = (mocks: MockedResponse[], step = 'review') => renderCampaigns(<NotificationWizardPage />, { mocks, entry: `/campaigns/app/notifications/c1/edit?step=${step}`, path: EDIT });

const toContent = () => toContentOf('Weekend pods');

const write = () => {
  type(/^Title/, 'Pods this weekend');
  type(/^Message/, 'See what is on near you');
};

/** From there to the last look, with a notification that can be sent. */
const toReview = async () => {
  await toContent();
  write();
  press('Next');
  await onStep('review');
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('who a notification goes to', () => {
  it('starts on the devices the settings name, and asks again for another', async () => {
    const asked = vi.fn();
    renderNew(base(audienceCheckMock(everybody, { onRequest: asked }), campaignSettingsMock(makeCampaignSettings({ app_devices: ['ANDROID', 'IOS'] }))));
    await pickAudience();
    expect(asked).toHaveBeenLastCalledWith({ channel: 'NOTIFICATION', audience: { kind: 'ALL_USERS', exclude_list_ids: [] }, devices: ['ANDROID', 'IOS'] });
    expect(device('Mobile website')).toHaveAttribute('aria-pressed', 'false');
    expect(device('Android app')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('app-reach')).toHaveTextContent('Android app: 300 get a push');
    fireEvent.click(device('iOS app'));
    await waitFor(() => expect(asked).toHaveBeenLastCalledWith(expect.objectContaining({ devices: ['ANDROID'] })), SLOW);
  });

  it('says who has an account and who does not, and goes on for the first only once that is agreed to', async () => {
    renderNew(base(audienceCheckMock(some)));
    await pickAudience(/Pune regulars/);
    expect(screen.getByTestId('check-sentence')).toHaveTextContent('You picked 1,284 people. 912 can get this notification. 372 will be left out.');
    expect(screen.getByTestId('app-reach')).toHaveTextContent('912 people have a Duncit account. 372 do not, and will not be touched.');
    press('Next');
    expect(await screen.findByTestId('audience-problem')).toHaveTextContent('Tick the box');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Continue with 912 and leave out the rest' }));
    press('Next');
    expect(await onStep('details')).toBeInTheDocument();
  });

  it('is on one device at least', async () => {
    renderNew(base(audienceCheckMock(everybody), campaignSettingsMock(makeCampaignSettings({ app_devices: ['WEB'] }))));
    await pickAudience();
    fireEvent.click(device('Mobile website'));
    expect(await screen.findByText('Pick at least one device')).toBeInTheDocument();
    press('Next');
    await settled();
    expect(await onStep('audience')).toBeInTheDocument();
    fireEvent.click(device('iOS app'));
    await waitFor(() => expect(screen.queryByText('Pick at least one device')).not.toBeInTheDocument());
  });

  it('starts on every device when the settings cannot be read', async () => {
    renderNew(base(audienceCheckMock(everybody), campaignSettingsMock(undefined, { failWith: 'No settings today' })));
    await screen.findByRole('combobox', { name: /^Audience/ }, SLOW);
    for (const name of ['Mobile website', 'Android app', 'iOS app']) expect(device(name)).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('what a notification says', () => {
  it('needs a title and a message, and a link that goes somewhere', async () => {
    renderNew();
    await toContent();
    type('Link', 'duncit');
    press('Next');
    expect(await screen.findByText('Use at least 3 characters')).toBeInTheDocument();
    expect(screen.getByText('Use at least 5 characters')).toBeInTheDocument();
    expect(screen.getByText('Use a full https:// link or an in-app path like /earn')).toBeInTheDocument();
    expect(await onStep('content')).toBeInTheDocument();
  });

  it('says what it may be before anything is wrong, and that its link is tracked', async () => {
    renderNew();
    await toContent();
    expect(screen.getByText('3 to 120 characters')).toBeInTheDocument();
    expect(screen.getByText('5 to 1000 characters')).toBeInTheDocument();
    expect(screen.getByText(/The link is tracked/)).toHaveTextContent('One to a Duncit web page also carries utm_source=push&utm_medium=campaign&utm_campaign=…. An app path stays as it is.');
  });

  it('says so when links are not tagged', async () => {
    renderNew(base(audienceCheckMock(everybody), campaignSettingsMock(makeCampaignSettings({ utm_enabled: false }))));
    await toContent();
    expect(screen.getByText(/The link is tracked/)).toHaveTextContent('Link tags are turned off in Campaign Settings.');
  });

  it('is seen as it is written, on the device that is picked', async () => {
    renderNew();
    await toContent();
    const push = () => screen.getByTestId('push-on-WEB');
    expect(push()).toHaveTextContent('Your titleYour message');
    expect(screen.getByTestId('inbox-row')).toHaveTextContent('Your title');
    write();
    expect(push()).toHaveTextContent('Duncit · nowPods this weekendSee what is on near you');
    const picture = screen.getByRole('group', { name: 'Picture' });
    expect(picture).toHaveAttribute('data-folder', '/notifications');
    fireEvent.click(within(picture).getByRole('button', { name: 'upload' }));
    expect(within(push()).getByRole('img', { name: 'The picture as people see it' })).toHaveAttribute('src', UPLOADED);

    const devices = screen.getByRole('group', { name: 'Preview on' });
    fireEvent.click(within(devices).getByRole('button', { name: 'iOS app' }));
    expect(screen.getByTestId('push-on-IOS')).toHaveTextContent('Pods this weekend');
    expect(screen.queryByTestId('push-on-WEB')).not.toBeInTheDocument();
    // The one that is on stays on.
    fireEvent.click(within(devices).getByRole('button', { name: 'iOS app' }));
    expect(screen.getByTestId('push-on-IOS')).toBeInTheDocument();
  });

  it('can be for their notifications only, with nothing on a locked screen', async () => {
    renderNew();
    await toContent();
    fireEvent.click(screen.getByRole('switch', { name: 'Inbox only, no push' }));
    expect(screen.getByText('No push is sent. It waits in their notifications.')).toBeInTheDocument();
    expect(screen.queryByTestId('push-on-WEB')).not.toBeInTheDocument();
    expect(screen.getByTestId('inbox-row')).toBeInTheDocument();
  });

  it('can be kept half written', async () => {
    const saved = vi.fn();
    renderNew([...base(), saveAppCampaignMock(undefined, { onRequest: saved })]);
    await toContent();
    press('Save as draft');
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Draft saved.'));
    expect(saved).toHaveBeenCalledWith({ input: expect.objectContaining({ channel: 'NOTIFICATION', notification: { title: '', body: '', image_url: '', link_url: '', silent: false }, schedule: { when: 'DRAFT' } }) });
  });

  it('is not kept while what is written of it is wrong', async () => {
    const saved = vi.fn();
    renderNew([...base(), saveAppCampaignMock(undefined, { onRequest: saved })]);
    await toContent();
    type(/^Title/, 'Hi');
    press('Save as draft');
    expect(await screen.findByText('Use at least 3 characters')).toBeInTheDocument();
    expect(saved).not.toHaveBeenCalled();
  });
});

describe('trying a notification out', () => {
  it('sends it to whoever is writing it', async () => {
    const sent = vi.fn();
    renderNew([...base(), sendAppTestMock(true, { onRequest: sent })]);
    await toContent();
    write();
    type('Link', ' /earn ');
    press('Send me a test');
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Test sent. Look at your phone, or at your notifications in the app.'));
    expect(sent).toHaveBeenCalledWith({ input: { title: 'Pods this weekend', body: 'See what is on near you', image_url: '', link_url: '/earn', silent: false } });
  });

  it('sends nothing that could not be sent for real', async () => {
    const sent = vi.fn();
    renderNew([...base(), sendAppTestMock(true, { onRequest: sent })]);
    await toContent();
    press('Send me a test');
    expect(await screen.findByText('Use at least 3 characters')).toBeInTheDocument();
    expect(sent).not.toHaveBeenCalled();
  });

  it('says why it could not be sent', async () => {
    renderNew([...base(), sendAppTestMock(true, { failWith: 'The push service is away' })]);
    await toContent();
    write();
    press('Send me a test');
    expect(await screen.findByText('The push service is away')).toBeInTheDocument();
    expect(toasts.notifySuccess).not.toHaveBeenCalled();
  });

  it('does not say it was sent when the server does not', async () => {
    renderNew([...base(), sendAppTestMock(false)]);
    await toContent();
    write();
    press('Send me a test');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send me a test' })).toBeEnabled());
    expect(toasts.notifySuccess).not.toHaveBeenCalled();
  });
});

describe('a new notification campaign', () => {
  it('goes from an audience to a name to its words to a last look, and out', async () => {
    const saved = vi.fn();
    const launched = vi.fn();
    const draft = makeCampaign({ id: 'c7', channel: 'NOTIFICATION', state: 'DRAFT' });
    renderNew([...base(), saveAppCampaignMock(draft, { onRequest: saved }), launchCampaignMock(undefined, { onRequest: launched })]);
    await toReview();

    const rows = screen.getByTestId('review-rows');
    expect(rows).toHaveTextContent('Campaign nameWeekend pods');
    expect(rows).toHaveTextContent('AudienceEvery active Duncit account');
    expect(rows).toHaveTextContent('Shown onMobile website, Android app, iOS app');
    expect(rows).toHaveTextContent('TitlePods this weekend');
    expect(rows).toHaveTextContent('MessageSee what is on near you');
    expect(rows).toHaveTextContent('Link—');
    expect(rows).toHaveTextContent('PushYes');
    const estimates = screen.getByTestId('review-estimates');
    expect(estimates).toHaveTextContent('600People who get it');
    expect(estimates).toHaveTextContent('About 1 minuteTime to send');
    expect(estimates).toHaveTextContent('550Get a push');
    expect(screen.getByTestId('push-on-WEB')).toHaveTextContent('Pods this weekend');

    press('Send now');
    await confirm('Send now');
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/app/notifications/c7'));
    expect(saved).toHaveBeenCalledWith({
      input: {
        channel: 'NOTIFICATION',
        name: 'Weekend pods',
        description: '',
        audience: { kind: 'ALL_USERS', exclude_list_ids: [] },
        devices: ['WEB', 'ANDROID', 'IOS'],
        ignore_quiet: false,
        schedule: { when: 'DRAFT' },
        notification: { title: 'Pods this weekend', body: 'See what is on near you', image_url: '', link_url: '', silent: false },
      },
    });
    expect(launched).toHaveBeenCalledWith({ channel: 'NOTIFICATION', id: 'c7', schedule: { when: 'NOW' } });
  });

  it('says why it could not be started, and where it was kept', async () => {
    renderNew([...base(), saveAppCampaignMock(), launchCampaignMock(undefined, { failWith: 'Nobody in this audience can be reached in the app.' })]);
    await toReview();
    press('Send now');
    await confirm('Send now');
    expect(await screen.findByText('Nobody in this audience can be reached in the app.')).toBeInTheDocument();
  });

  it('says what the server refuses of it on its field, and opens the step that is on', async () => {
    renderNew([...base(), saveAppCampaignMock(), launchCampaignMock(undefined, { failWith: 'Write a title of at least 3 characters', failOn: 'notification.title' })]);
    await toReview();
    press('Send now');
    await confirm('Send now');
    expect(await onStep('content')).toBeInTheDocument();
    expect(whereabouts()).toBe(`${NEW}?step=content`);
    expect(await screen.findByRole('textbox', { name: /^Title/ })).toHaveAccessibleDescription('Write a title of at least 3 characters');
  });

  it('is sent, and says so', async () => {
    renderNew([...base(), saveAppCampaignMock(), launchCampaignMock()]);
    await toReview();
    expect(screen.getByRole('radiogroup', { name: 'When to send' })).toBeInTheDocument();
    press('Send now');
    expect(await screen.findByRole('dialog', { name: 'Send to 600 people?' })).toHaveTextContent('“Weekend pods” starts going out now to 600 people.');
    await confirm('Send now');
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('The campaign is going out.'));
  });

  it('waits for quiet hours only when there is a push to hear', async () => {
    renderNew(base(audienceCheckMock(everybody), campaignSettingsMock(makeCampaignSettings({ quiet_enabled: true }))));
    await toReview();
    expect(await screen.findByText(/Quiet hours are on/)).toBeInTheDocument();
    press('Back');
    await onStep('content');
    fireEvent.click(screen.getByRole('switch', { name: 'Inbox only, no push' }));
    press('Next');
    await onStep('review');
    expect(screen.queryByText(/Quiet hours are on/)).not.toBeInTheDocument();
    expect(screen.getByTestId('review-estimates')).toHaveTextContent('0Get a push');
    expect(screen.getByTestId('review-rows')).toHaveTextContent('PushInbox only, no push');
  });
});

describe('a stored notification campaign', () => {
  it('opens as it was written, on its own devices', async () => {
    renderEdit([...base(), notificationCampaignMock()], 'content');
    expect(await screen.findByRole('heading', { name: 'Edit Weekend pods' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /^Title/ })).toHaveValue('Pods this weekend');
    expect(screen.getByRole('textbox', { name: 'Link' })).toHaveValue('/pod-ideas');
    expect(screen.getByRole('group', { name: 'Picture' })).toHaveAttribute('data-value', PICTURE);
    expect(screen.getByTestId('push-on-ANDROID')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Preview on' })).queryByRole('button', { name: 'Mobile website' })).not.toBeInTheDocument();
  });

  it('that is booked keeps its time, and saves over itself', async () => {
    const saved = vi.fn();
    const asked = vi.fn();
    renderEdit([
      ...base(audienceCheckMock(everybody, { onRequest: asked })),
      notificationCampaignMock(makeNotificationSource({ state: 'SCHEDULED', scheduled_at: '2030-12-12T04:30:00.000Z' })),
      saveAppCampaignMock(undefined, { onRequest: saved }),
      launchCampaignMock(),
    ]);
    await onStep('review');
    expect(screen.getByRole('radio', { name: 'Schedule' })).toBeChecked();
    await waitFor(() => expect(screen.getByTestId('review-estimates')).toHaveTextContent('600People who get it'), SLOW);
    expect(asked).toHaveBeenLastCalledWith({ channel: 'NOTIFICATION', audience: { kind: 'LIST', list_id: 'l1', exclude_list_ids: ['l2'] }, devices: ['ANDROID', 'IOS'], campaign_id: 'c1' });
    press('Schedule');
    await confirm('Schedule');
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/app/notifications/c7'));
    expect(saved).toHaveBeenCalledWith({ input: expect.objectContaining({ id: 'c1', devices: ['ANDROID', 'IOS'], ignore_quiet: true, notification: makeNotification() }) });
  });

  it('cannot be changed once it has started', async () => {
    renderEdit([...base(), notificationCampaignMock(makeNotificationSource({ state: 'SENDING' }))]);
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/app/notifications/c1'));
  });
});

describe('a copy of a notification campaign', () => {
  it('is a new one, named as a copy and written the same', async () => {
    const saved = vi.fn();
    renderNew([...base(), notificationCampaignMock(makeNotificationSource({ state: 'SENT' })), saveAppCampaignMock(undefined, { onRequest: saved })], `${NEW}?from=c1`);
    await screen.findByTestId('check-sentence', undefined, SLOW);
    press('Next');
    await onStep('details');
    expect(screen.getByRole('textbox', { name: /Campaign name/ })).toHaveValue('Copy of Weekend pods');
    press('Next');
    await onStep('content');
    press('Save as draft');
    await waitFor(() => expect(saved).toHaveBeenCalled());
    const { input } = saved.mock.calls[0][0] as { input: Record<string, unknown> };
    expect(input).toMatchObject({ name: 'Copy of Weekend pods', notification: makeNotification(), devices: ['ANDROID', 'IOS'] });
    expect(input).not.toHaveProperty('id');
  });
});
