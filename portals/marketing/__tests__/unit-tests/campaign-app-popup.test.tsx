import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { base, confirm, device, everybody, onStep, pickAudience, press, SLOW, toContent as toContentOf, type } from '../app-campaign-testkit';
import { renderCampaigns, settled, whereabouts } from '../campaign-testkit';
import { audienceCheckMock, campaignSettingsMock, launchCampaignMock, makeCampaignSettings } from '../mocks';
import { makePopup, makePopupSource, PICTURE, popupCampaignMock, saveAppCampaignMock } from '../mocks/app-campaigns.mock';
import { UPLOADED } from '../mocks/picture-field.mock';

vi.mock('@duncit/media-picker', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/media-picker')>()),
  SingleImageUploadField: (await import('../mocks/picture-field.mock')).PictureFieldStub,
}));
// The picker's own sections and popups are MUI's to test; here it is a box that holds a local date.
vi.mock('@mui/x-date-pickers/DateTimePicker', () => ({
  DateTimePicker: ({ label, value, minDateTime, onChange, slotProps }: {
    label: string;
    value: Date | null;
    minDateTime?: Date;
    onChange: (date: Date | null) => void;
    slotProps: { textField: { helperText?: string; error?: boolean } };
  }) => {
    const pad = (part: number) => String(part).padStart(2, '0');
    const local = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
    return (
      <label>
        {label}
        <input
          aria-label={label}
          aria-invalid={slotProps.textField.error}
          data-min={minDateTime && local(minDateTime)}
          value={value ? local(value) : ''}
          onChange={(event) => onChange(event.target.value ? new Date(event.target.value) : null)}
        />
        <span>{slotProps.textField.helperText}</span>
      </label>
    );
  },
}));
const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));

import PopupWizardPage from '../../src/pages/campaigns/app/popup/PopupWizardPage';

const NEW = '/campaigns/app/popups/new';
const EDIT = '/campaigns/app/popups/:id/edit';
/** 10 in the morning on 12 December 2030, where the admin is. */
const MOMENT = '2030-12-12T04:30:00.000Z';
const WALL = '2030-12-12T10:00';

const renderNew = (mocks: MockedResponse[] = base(), entry = NEW) => renderCampaigns(<PopupWizardPage />, { mocks, entry, path: NEW });
const renderEdit = (mocks: MockedResponse[], step = 'review') => renderCampaigns(<PopupWizardPage />, { mocks, entry: `/campaigns/app/popups/c1/edit?step=${step}`, path: EDIT });

const toContent = () => toContentOf('Diwali popup');
const picture = () => screen.getByRole('group', { name: 'Popup image' });
const upload = () => fireEvent.click(within(picture()).getByRole('button', { name: 'upload' }));

/** From there to the last look, with a popup that can be shown. */
const toReview = async () => {
  await toContent();
  upload();
  press('Next');
  await onStep('review');
};

const ends = () => screen.getByRole('radiogroup', { name: 'When it stops' });
const stop = (name: string) => fireEvent.click(within(ends()).getByRole('radio', { name }));
const stopsOn = (value: string) => fireEvent.change(screen.getByLabelText('Stops on'), { target: { value } });

beforeEach(() => {
  vi.clearAllMocks();
});

describe('who a popup is shown to', () => {
  it('starts on the devices the settings name, and asks again for another', async () => {
    const asked = vi.fn();
    renderNew(base(audienceCheckMock(everybody, { onRequest: asked }), campaignSettingsMock(makeCampaignSettings({ app_devices: ['IOS'] }))));
    await pickAudience();
    expect(asked).toHaveBeenLastCalledWith({ channel: 'POPUP', audience: { kind: 'ALL_USERS', exclude_list_ids: [] }, devices: ['IOS'] });
    fireEvent.click(device('Mobile website'));
    await waitFor(() => expect(asked).toHaveBeenLastCalledWith(expect.objectContaining({ devices: expect.arrayContaining(['WEB', 'IOS']) })), SLOW);
  });
});

describe('what a popup shows', () => {
  it('needs its picture, and a button needs somewhere to go', async () => {
    renderNew();
    await toContent();
    type('Button text', 'See pods');
    press('Next');
    expect(await screen.findByText('Add the picture')).toHaveAttribute('role', 'alert');
    expect(screen.getByText('Give the button a link')).toBeInTheDocument();
    expect(await onStep('content')).toBeInTheDocument();
    upload();
    await waitFor(() => expect(screen.queryByText('Add the picture')).not.toBeInTheDocument());
  });

  it('needs a button to say something, and to go somewhere that is an address', async () => {
    renderNew();
    await toContent();
    upload();
    type('Button link', '/pod-ideas');
    press('Next');
    expect(await screen.findByText('Give the button a label')).toBeInTheDocument();
    type('Button text', 'See pods');
    type('Button link', 'intent://scan');
    press('Next');
    expect(await screen.findByText('Use a full https:// link or an in-app path like /earn')).toBeInTheDocument();
    expect(screen.queryByText('Give the button a label')).not.toBeInTheDocument();
    type('Button link', '/pod-ideas');
    press('Next');
    expect(await onStep('review')).toBeInTheDocument();
  });

  it('can lose its picture again', async () => {
    renderNew();
    await toContent();
    upload();
    fireEvent.click(within(picture()).getByRole('button', { name: 'take away' }));
    expect(await screen.findByText('Add the picture')).toBeInTheDocument();
    expect(screen.getByText('The picture shows here.')).toBeInTheDocument();
  });

  it('is seen on a phone as it is written', async () => {
    renderNew();
    await toContent();
    const phone = screen.getByRole('region', { name: 'The popup on a phone' });
    expect(phone).toHaveTextContent('The picture shows here.');
    expect(within(phone).getByTestId('popup-close')).toBeInTheDocument();
    expect(phone).not.toHaveTextContent('Tap anywhere to close');

    upload();
    type('Button text', 'See pods');
    expect(within(phone).getByRole('img', { name: 'The picture as people see it' })).toHaveAttribute('src', UPLOADED);
    expect(phone).toHaveTextContent('See pods');
    expect(picture()).toHaveAttribute('data-folder', '/app-popups');

    fireEvent.click(screen.getByRole('switch', { name: 'Show a close button' }));
    expect(within(phone).queryByTestId('popup-close')).not.toBeInTheDocument();
    expect(phone).toHaveTextContent('Tap anywhere to close');
  });

  it('says that its link is tracked', async () => {
    renderNew();
    await toContent();
    expect(screen.getByText(/The link is tracked/)).toHaveTextContent('utm_source=app_popup&utm_medium=campaign');
    expect(screen.getByText('Optional. Up to 60 characters, with a link below.')).toBeInTheDocument();
  });

  it('can be kept half written', async () => {
    const saved = vi.fn();
    renderNew([...base(), saveAppCampaignMock(undefined, { onRequest: saved })]);
    await toContent();
    press('Save as draft');
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Draft saved.'));
    expect(saved).toHaveBeenCalledWith({ input: expect.objectContaining({ channel: 'POPUP', popup: { image_url: '', cta_label: '', cta_url: '', close_button_enabled: true }, schedule: { when: 'DRAFT' } }) });
  });

  it('is not kept with half a button', async () => {
    const saved = vi.fn();
    renderNew([...base(), saveAppCampaignMock(undefined, { onRequest: saved })]);
    await toContent();
    type('Button text', 'See pods');
    type('Button link', 'duncit');
    press('Save as draft');
    expect(await screen.findByText('Use a full https:// link or an in-app path like /earn')).toBeInTheDocument();
    await settled();
    expect(saved).not.toHaveBeenCalled();
  });
});

describe('a new popup campaign', () => {
  it('goes from an audience to a name to its picture to a last look, and on air', async () => {
    const saved = vi.fn();
    const launched = vi.fn();
    renderNew([...base(), saveAppCampaignMock(undefined, { onRequest: saved }), launchCampaignMock(undefined, { onRequest: launched })]);
    await toContent();
    upload();
    type('Button text', 'See pods');
    type('Button link', '/pod-ideas');
    press('Next');
    await onStep('review');

    const rows = screen.getByTestId('review-rows');
    expect(rows).toHaveTextContent('Campaign nameDiwali popup');
    expect(rows).toHaveTextContent('Shown onMobile website, Android app, iOS app');
    expect(rows).toHaveTextContent('Button textSee pods');
    expect(rows).toHaveTextContent('Button link/pod-ideas');
    expect(rows).toHaveTextContent('Show a close buttonYes');
    const estimates = screen.getByTestId('review-estimates');
    expect(estimates).toHaveTextContent('600People who get it');
    // It is shown, not sent: it takes no time and makes no sound.
    expect(estimates).not.toHaveTextContent('Time to send');
    expect(estimates).not.toHaveTextContent('Get a push');
    expect(screen.getByRole('region', { name: 'The popup on a phone' })).toHaveTextContent('See pods');
    expect(await within(ends()).findByRole('radio', { name: 'After 7 days' })).toBeChecked();

    press('Show now');
    const dialog = await screen.findByRole('dialog', { name: 'Show to 600 people?' });
    expect(dialog).toHaveTextContent('“Diwali popup” goes on air now for 600 people.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Show now' }));
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/app/popups/c7'));
    expect(toasts.notifySuccess).toHaveBeenCalledWith('The campaign is going on air.');
    expect(saved).toHaveBeenCalledWith({
      input: {
        channel: 'POPUP',
        name: 'Diwali popup',
        description: '',
        audience: { kind: 'ALL_USERS', exclude_list_ids: [] },
        devices: ['WEB', 'ANDROID', 'IOS'],
        ignore_quiet: false,
        schedule: { when: 'DRAFT' },
        ends_at: null,
        open_ended: false,
        popup: { image_url: UPLOADED, cta_label: 'See pods', cta_url: '/pod-ideas', close_button_enabled: true },
      },
    });
    expect(launched).toHaveBeenCalledWith({ channel: 'POPUP', id: 'c7', schedule: { when: 'NOW' } });
  });

  it('says nothing of quiet hours: it makes no sound', async () => {
    renderNew(base(audienceCheckMock(everybody), campaignSettingsMock(makeCampaignSettings({ quiet_enabled: true }))));
    await toReview();
    await settled();
    expect(screen.queryByText(/Quiet hours are on/)).not.toBeInTheDocument();
  });

  it('is asked when to show it, never to send it', async () => {
    renderNew();
    await toReview();
    const when = screen.getByRole('radiogroup', { name: 'When to show it' });
    expect(within(when).getAllByRole('radio').map((radio) => radio.closest('label')?.textContent)).toEqual(['Show now', 'Schedule', 'Save as draft']);
    expect(within(when).getByRole('radio', { name: 'Show now' })).toBeChecked();
    expect(screen.queryByText(/\bsend\b/i)).not.toBeInTheDocument();
  });

  it('can be booked, and is asked about as that', async () => {
    const launched = vi.fn();
    renderNew([...base(), saveAppCampaignMock(), launchCampaignMock(undefined, { onRequest: launched })]);
    await toReview();
    fireEvent.click(screen.getByRole('radio', { name: 'Schedule' }));
    fireEvent.change(screen.getByLabelText('Date and time'), { target: { value: WALL } });
    press('Schedule');
    const dialog = await screen.findByRole('dialog', { name: 'Schedule for 600 people?' });
    expect(dialog).toHaveTextContent('“Diwali popup” goes on air on 12 Dec 2030 · 10:00 for 600 people.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Schedule' }));
    await waitFor(() => expect(launched).toHaveBeenCalledWith({ channel: 'POPUP', id: 'c7', schedule: { when: 'LATER', at: MOMENT } }));
    expect(toasts.notifySuccess).toHaveBeenCalledWith('Scheduled for 12 Dec 2030 · 10:00.');
  });

  it('says why it could not be started', async () => {
    renderNew([...base(), saveAppCampaignMock(), launchCampaignMock(undefined, { failWith: 'Only a campaign that has not started can be shown' })]);
    await toReview();
    press('Show now');
    await confirm('Show now');
    expect(await screen.findByText('Only a campaign that has not started can be shown')).toBeInTheDocument();
    expect(whereabouts()).toBe(`${NEW}?step=review`);
  });

  it('says what the server refuses of it on its field, and opens the step that is on', async () => {
    renderNew([...base(), saveAppCampaignMock(), launchCampaignMock(undefined, { failWith: 'A button needs a link to open', failOn: 'popup.cta_url' })]);
    await toReview();
    press('Show now');
    await confirm('Show now');
    expect(await onStep('content')).toBeInTheDocument();
    expect(await screen.findByRole('textbox', { name: 'Button link' })).toHaveAccessibleDescription('A button needs a link to open');
  });

  it('says what the server refuses of when it stops under that', async () => {
    renderNew([...base(), saveAppCampaignMock(undefined, { failWith: 'That end has passed. Pick a later one.', failOn: 'ends_at' })]);
    await toReview();
    stop('On a date and time');
    stopsOn(WALL);
    press('Show now');
    await confirm('Show now');
    await waitFor(() => expect(screen.getAllByText('That end has passed. Pick a later one.')).toHaveLength(2));
    expect(screen.getByLabelText('Stops on')).toHaveAttribute('aria-invalid', 'true');
    expect(whereabouts()).toBe(`${NEW}?step=review`);
  });
});

describe('when a popup stops', () => {
  it('can be a moment, on the admin’s clock', async () => {
    const saved = vi.fn();
    renderNew([...base(), saveAppCampaignMock(undefined, { onRequest: saved }), launchCampaignMock()]);
    await toReview();
    stop('On a date and time');
    expect(await screen.findByText('Time zone: Asia/Kolkata')).toBeInTheDocument();
    stopsOn(WALL);
    expect(screen.getByLabelText('Stops on')).toHaveValue(WALL);
    press('Show now');
    await confirm('Show now');
    await waitFor(() => expect(saved).toHaveBeenCalledWith({ input: expect.objectContaining({ ends_at: MOMENT, open_ended: false }) }));
  });

  it('has to be picked, and to come after it starts', async () => {
    const saved = vi.fn();
    renderNew([...base(), saveAppCampaignMock(undefined, { onRequest: saved })]);
    await toReview();
    stop('On a date and time');
    press('Show now');
    expect(await screen.findByText('Pick a date and time')).toBeInTheDocument();
    expect(screen.getByLabelText('Stops on')).toHaveAttribute('aria-invalid', 'true');
    stopsOn('2020-01-01T10:00');
    expect(await screen.findByText('It has to stop after it starts')).toBeInTheDocument();
    stopsOn('');
    expect(await screen.findByText('Pick a date and time')).toBeInTheDocument();
    expect(saved).not.toHaveBeenCalled();
  });

  it('cannot be before the time it is booked for', async () => {
    renderNew();
    await toReview();
    fireEvent.click(screen.getByRole('radio', { name: 'Schedule' }));
    stop('On a date and time');
    expect(screen.getByLabelText('Stops on')).not.toHaveAttribute('data-min', WALL);
    fireEvent.change(screen.getByLabelText('Date and time'), { target: { value: WALL } });
    expect(screen.getByLabelText('Stops on')).toHaveAttribute('data-min', WALL);
    stopsOn('2030-12-12T09:00');
    expect(await screen.findByText('It has to stop after it starts')).toBeInTheDocument();
    stopsOn('2030-12-13T09:00');
    await waitFor(() => expect(screen.queryByText('It has to stop after it starts')).not.toBeInTheDocument());
  });

  it('says everything that is wrong at once', async () => {
    renderNew();
    await toReview();
    fireEvent.click(screen.getByRole('radio', { name: 'Schedule' }));
    stop('On a date and time');
    press('Schedule');
    expect(await screen.findAllByText('Pick a date and time')).toHaveLength(2);
    // And no longer than it is so.
    fireEvent.change(screen.getByLabelText('Date and time'), { target: { value: WALL } });
    await waitFor(() => expect(screen.getAllByText('Pick a date and time')).toHaveLength(1));
    expect(screen.getByLabelText('Date and time')).toHaveAttribute('aria-invalid', 'false');
    stopsOn('2030-12-13T09:00');
    await waitFor(() => expect(screen.queryByText('Pick a date and time')).not.toBeInTheDocument());
  });

  it('can be when somebody ends it', async () => {
    const saved = vi.fn();
    renderNew([...base(), saveAppCampaignMock(undefined, { onRequest: saved }), launchCampaignMock()]);
    await toReview();
    stop('When somebody ends it');
    expect(screen.queryByLabelText('Stops on')).not.toBeInTheDocument();
    press('Show now');
    await confirm('Show now');
    await waitFor(() => expect(saved).toHaveBeenCalledWith({ input: expect.objectContaining({ ends_at: null, open_ended: true }) }));
  });

  it('is after one day when that is what the settings say', async () => {
    renderNew(base(audienceCheckMock(everybody), campaignSettingsMock(makeCampaignSettings({ popup_days: 1 }))));
    await toReview();
    expect(await within(ends()).findByRole('radio', { name: 'After 1 day' })).toBeChecked();
  });

  it('is after the settings’ days when those cannot be read', async () => {
    renderNew(base(audienceCheckMock(everybody), campaignSettingsMock(undefined, { failWith: 'No settings today' })));
    await toReview();
    expect(within(ends()).getByRole('radio', { name: 'After the days Campaign Settings say' })).toBeChecked();
  });
});

describe('a stored popup campaign', () => {
  it('opens as it was written', async () => {
    renderEdit([...base(), popupCampaignMock(makePopupSource({}, { popup: makePopup({ close_button_enabled: false }) }))], 'content');
    expect(await screen.findByRole('heading', { name: 'Edit Diwali popup' })).toBeInTheDocument();
    expect(picture()).toHaveAttribute('data-value', PICTURE);
    expect(screen.getByRole('textbox', { name: 'Button text' })).toHaveValue('See pods');
    expect(screen.getByRole('textbox', { name: 'Button link' })).toHaveValue('/pod-ideas');
    expect(screen.getByRole('switch', { name: 'Show a close button' })).not.toBeChecked();
  });

  it('that is booked keeps its time and when it stops, and saves over itself', async () => {
    const saved = vi.fn();
    const launched = vi.fn();
    const ends_at = '2030-12-20T04:30:00.000Z';
    renderEdit([
      ...base(),
      popupCampaignMock(makePopupSource({ state: 'SCHEDULED', scheduled_at: MOMENT }, { ends_at })),
      saveAppCampaignMock(undefined, { onRequest: saved }),
      launchCampaignMock(undefined, { onRequest: launched }),
    ]);
    await onStep('review');
    expect(screen.getByRole('radio', { name: 'Schedule' })).toBeChecked();
    expect(screen.getByLabelText('Date and time')).toHaveValue(WALL);
    expect(within(ends()).getByRole('radio', { name: 'On a date and time' })).toBeChecked();
    expect(screen.getByLabelText('Stops on')).toHaveValue('2030-12-20T10:00');
    await waitFor(() => expect(screen.getByTestId('review-estimates')).toHaveTextContent('600People who get it'), SLOW);
    press('Schedule');
    await confirm('Schedule');
    await waitFor(() => expect(launched).toHaveBeenCalledWith({ channel: 'POPUP', id: 'c7', schedule: { when: 'LATER', at: MOMENT } }));
    expect(saved).toHaveBeenCalledWith({ input: expect.objectContaining({ id: 'c1', devices: ['ANDROID', 'IOS'], ends_at, open_ended: false, popup: makePopup() }) });
  });

  it('cannot be changed once it is on air', async () => {
    renderEdit([...base(), popupCampaignMock(makePopupSource({ state: 'LIVE' }))]);
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/app/popups/c1'));
  });
});

describe('a copy of a popup campaign', () => {
  const copied = async (source: ReturnType<typeof makePopupSource>) => {
    const saved = vi.fn();
    renderNew([...base(), popupCampaignMock(source), saveAppCampaignMock(undefined, { onRequest: saved })], `${NEW}?from=c1`);
    await screen.findByTestId('check-sentence', undefined, SLOW);
    press('Next');
    await onStep('details');
    expect(screen.getByRole('textbox', { name: /Campaign name/ })).toHaveValue('Copy of Diwali popup');
    press('Next');
    await onStep('content');
    press('Save as draft');
    await waitFor(() => expect(saved).toHaveBeenCalled());
    return (saved.mock.calls[0][0] as { input: Record<string, unknown> }).input;
  };

  it('is a new one, written the same, that stops when a new one does', async () => {
    const input = await copied(makePopupSource({ state: 'ENDED' }, { ends_at: '2026-11-01T04:30:00.000Z' }));
    expect(input).toMatchObject({ name: 'Copy of Diwali popup', popup: makePopup(), devices: ['ANDROID', 'IOS'], ends_at: null, open_ended: false });
    expect(input).not.toHaveProperty('id');
  });

  it('is open ended when the other was', async () => {
    expect(await copied(makePopupSource({ state: 'LIVE' }, { open_ended: true }))).toMatchObject({ ends_at: null, open_ended: true });
  });
});
