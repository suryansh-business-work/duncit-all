import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { renderCampaigns, settled } from '../../../../../__tests__/campaign-testkit';
import type { SocialChannel } from '../../channels';
import { newPost, type CampaignPostValues } from '../posts/post-values';

vi.mock('@duncit/media-picker', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/media-picker')>()),
  MediaListField: (await import('../../../../../__tests__/mocks/media-list-field.mock')).MediaListFieldStub,
}));
// The picker's own sections and popups are MUI's to test; here it is a box that holds what the clock reads.
vi.mock('@mui/x-date-pickers/DateTimePicker', () => ({
  DateTimePicker: ({ label, value, onChange, slotProps }: {
    label: string;
    value: Date | null;
    onChange: (date: Date | null) => void;
    slotProps: { textField: { helperText?: string; error?: boolean } };
  }) => {
    const pad = (part: number) => String(part).padStart(2, '0');
    const local = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
    return (
      <label>
        {label}
        <input aria-label={label} aria-invalid={slotProps.textField.error} value={value ? local(value) : ''} onChange={(event) => onChange(event.target.value ? new Date(event.target.value) : null)} />
        <span data-testid="own-time-help">{slotProps.textField.helperText}</span>
      </label>
    );
  },
}));

import CampaignPostForm, { campaignPostSchema, fromPostForm, isWritten, modeOf, toPostForm } from '.';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
const IMAGE_URL = 'https://ik.imagekit.io/duncit/run.jpg';
const IMAGE = { url: IMAGE_URL, type: 'IMAGE' as const };
/** As it reads on the admin's clock, and the moment that is in Asia/Kolkata. */
const WALL = '2099-12-12T10:00';
const MOMENT = '2099-12-12T04:30:00.000Z';

const onKeep = vi.fn<(post: CampaignPostValues) => void>();
const onCancel = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
});

const renderForm = async (initial = newPost(), channel: SocialChannel = 'INSTAGRAM') => {
  renderCampaigns(<CampaignPostForm channel={channel} initial={initial} onCancel={onCancel} onKeep={onKeep} />);
  await settled();
};
const text = () => screen.getByRole('textbox', { name: /What do you want to say/ });
const ownTime = () => screen.getByLabelText('Its own date and time');
const keep = () => fireEvent.click(screen.getByRole('button', { name: 'Keep post' }));
const kept = async (): Promise<CampaignPostValues> => {
  await waitFor(() => expect(onKeep).toHaveBeenCalled());
  return onKeep.mock.calls[0][0];
};

describe('the rules of one post', () => {
  it('are the composer’s for its network, whichever accounts it goes to', () => {
    const says = (channel: SocialChannel, over: Partial<CampaignPostValues>) =>
      (campaignPostSchema(t, channel).safeParse(toPostForm(channel, newPost(over))).error?.issues ?? []).map((issue) => `${issue.path.join('.')}: ${issue.message}`);
    expect(says('INSTAGRAM', { text: 'Join us' })).toEqual(['media: Instagram needs an image or video']);
    expect(says('LINKEDIN', { text: 'Join us' })).toEqual([]);
    expect(says('X', { text: 'x'.repeat(281) })).toEqual(['text: X allows 280 characters']);
    expect(says('INSTAGRAM', { text: 'Join us', media: [IMAGE], scheduled_at: '2020-01-01T00:00:00.000Z' })).toEqual(['scheduled_at: Pick a date and time in the future']);
    expect(says('INSTAGRAM', { text: 'Join us', media: [IMAGE], collaborators: ['not a handle'] })[0]).toContain('collaborators');
  });

  it('are those of a time only when it has one', () => {
    expect([modeOf(''), modeOf(MOMENT)]).toEqual(['NOW', 'SCHEDULE']);
    expect(toPostForm('X', newPost({ scheduled_at: MOMENT }))).toMatchObject({ mode: 'SCHEDULE', account_ids: ['X'] });
  });
});

describe('what is kept of a post', () => {
  it('is what the form holds, over what only the campaign knows', () => {
    const post = newPost({ id: 'p1', idea_id: 'i1' });
    expect(fromPostForm(post, { ...toPostForm('X', post), text: 'Written over' })).toEqual({ ...post, text: 'Written over' });
  });

  it('is something once there are words or a picture', () => {
    expect([isWritten({ text: ' ', media: [] }), isWritten({ text: 'a', media: [] }), isWritten({ text: '', media: [IMAGE] })]).toEqual([false, true, true]);
  });
});

describe('writing a post', () => {
  it('keeps what was written, at a time on the admin’s clock', async () => {
    await renderForm();
    fireEvent.change(text(), { target: { value: 'Join us' } });
    fireEvent.change(screen.getByLabelText('Image or video (optional)'), { target: { value: IMAGE_URL } });
    fireEvent.change(ownTime(), { target: { value: WALL } });
    expect(ownTime()).toHaveValue(WALL);
    expect(screen.getByTestId('own-time-help')).toHaveTextContent('Leave it empty to go out with the campaign. Time zone: Asia/Kolkata');
    keep();
    expect(await kept()).toMatchObject({ id: '', text: 'Join us', media: [IMAGE], post_type: 'FEED', scheduled_at: MOMENT });
  });

  it('keeps one that is not finished, as long as something is written in it', async () => {
    await renderForm();
    keep();
    expect(await screen.findByText('Write something or add an image or video')).toBeInTheDocument();
    expect(onKeep).not.toHaveBeenCalled();
    fireEvent.change(text(), { target: { value: 'No picture yet' } });
    keep();
    expect((await kept()).text).toBe('No picture yet');
  });

  it('says nothing of a blank one, and what one that was opened still lacks', async () => {
    await renderForm();
    expect(screen.getByTestId('media-list-help')).toHaveTextContent('Instagram needs an image or video; YouTube needs a video.');
  });

  it('says at once what a post that was started still lacks', async () => {
    await renderForm(newPost({ text: 'From an idea' }));
    await waitFor(() => expect(screen.getByTestId('media-list-help')).toHaveTextContent(/^Instagram needs an image or video$/));
  });

  it('says when its time has passed, and takes it with the campaign once that is cleared', async () => {
    await renderForm(newPost({ text: 'Join us', media: [IMAGE], scheduled_at: '2020-01-01T04:30:00.000Z' }));
    await waitFor(() => expect(screen.getByTestId('own-time-help')).toHaveTextContent(/^Pick a date and time in the future$/));
    fireEvent.change(ownTime(), { target: { value: '' } });
    await waitFor(() => expect(screen.getByTestId('own-time-help')).toHaveTextContent(/^Leave it empty/));
    keep();
    expect((await kept()).scheduled_at).toBe('');
  });

  it('counts its words against what the network allows', async () => {
    await renderForm(newPost({ text: 'Join us' }), 'X');
    expect(within(screen.getByTestId('social-post-limits')).getByText('X: 7 / 280')).toBeInTheDocument();
    expect(screen.getByText('Links become tracked short links when it goes out.')).toBeInTheDocument();
  });

  it('asks how it shows, for collaborators and for a first comment only where the network has them', async () => {
    await renderForm(newPost({ text: 'Join us', media: [IMAGE] }));
    expect(screen.getByRole('combobox', { name: /^Post type/ })).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'First comment (Instagram)' }), { target: { value: '#run' } });
    expect(screen.getByTestId('social-post-collaborators')).toBeInTheDocument();
    keep();
    expect((await kept()).first_comment).toBe('#run');
  });

  it('asks for none of them on a network that has only feed posts', async () => {
    await renderForm(newPost(), 'LINKEDIN');
    expect(screen.queryByRole('combobox', { name: /^Post type/ })).not.toBeInTheDocument();
    expect(screen.queryByTestId('social-post-collaborators')).not.toBeInTheDocument();
  });

  it('can be left as it was', async () => {
    await renderForm();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
    expect(onKeep).not.toHaveBeenCalled();
  });

  it('does nothing by itself when Enter is pressed in it', async () => {
    await renderForm(newPost({ text: 'Join us' }));
    fireEvent.submit(screen.getByTestId('campaign-post-form'));
    expect(onKeep).not.toHaveBeenCalled();
  });
});
