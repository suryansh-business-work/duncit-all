import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { WA_FORM_LIMITS } from '@duncit/forms/schemas';
import { WaAddLeadsForm } from '@/forms/wa-add-leads';
import { WaLeadEditForm, type WaLeadEditValues } from '@/forms/wa-lead-edit';
import { WaMessageForm } from '@/forms/wa-message';
import { WaSafetyForm, type WaSafetyFormValues } from '@/forms/wa-safety';

const { upload } = vi.hoisted(() => ({ upload: vi.fn() }));
vi.mock('@duncit/media-picker', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/media-picker')>()),
  useImagekitDirectUpload: () => ({ upload, uploading: false }),
}));

const tooLong = (limit: number) => 'a'.repeat(limit + 1);
const manyTags = (count: number) => Array.from({ length: count }, (_item, index) => `tag ${index}`);

/** What the WhatsApp forms say and refuse; their happy paths are in each form's own spec. */
const onSubmit = vi.fn();
beforeEach(() => {
  onSubmit.mockReset();
  upload.mockReset();
});

describe('one WhatsApp message', () => {
  const setup = () =>
    render(
      <MockedProvider>
        <WaMessageForm leadId="l1" onSubmit={onSubmit} />
      </MockedProvider>,
    );

  it('keeps what was written when Write with AI is cancelled', async () => {
    setup();
    fireEvent.change(screen.getByTestId('wa-message-text'), { target: { value: 'See you Sunday' } });
    fireEvent.click(screen.getByRole('button', { name: 'Write with AI' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Write with AI' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByTestId('wa-message-text')).toHaveValue('See you Sunday');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('asks for the file again when its upload gave no link', async () => {
    upload.mockResolvedValue('');
    setup();
    fireEvent.change(screen.getByTestId('wa-media-input'), { target: { files: [new File(['x'], 'poster.jpg', { type: 'image/jpeg' })] } });
    // The text is a caption from here on, so the picked file was taken.
    await screen.findByLabelText('Caption');
    fireEvent.click(screen.getByTestId('wa-message-send'));
    expect(await screen.findByText('Add the file to send.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('adding people to leads', () => {
  it('says when there are too many tags, and adds nobody', async () => {
    render(<WaAddLeadsForm lists={[]} busy={false} onSubmit={onSubmit} onCancel={vi.fn()} />);
    const box = screen.getByRole('combobox', { name: 'Tags' });
    for (const tag of manyTags(WA_FORM_LIMITS.tags + 1)) {
      fireEvent.change(box, { target: { value: tag } });
      fireEvent.keyDown(box, { key: 'Enter' });
    }
    fireEvent.click(screen.getByTestId('wa-add-submit'));
    expect(await screen.findByText('Use up to 30 tags.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('one lead', () => {
  const values: WaLeadEditValues = {
    name: 'Asha Rao',
    city: 'Lucknow',
    area: '',
    state: '',
    user_type: '',
    language: '',
    stage: 'NEW',
    tags: ['VIP'],
    list_ids: [],
    notes: '',
    do_not_campaign: false,
    do_not_campaign_reason: '',
  };
  const setup = (over: Partial<WaLeadEditValues>) =>
    render(
      <WaLeadEditForm
        defaultValues={{ ...values, ...over }}
        lists={[]}
        suggestions={{ cities: [], areas: [], states: [], userTypes: [], languages: [], tags: [] }}
        saving={false}
        onSubmit={onSubmit}
      />,
    );
  const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save' }));

  it('says which place is too long, under that place, and saves nothing', async () => {
    setup({});
    fireEvent.change(screen.getByRole('combobox', { name: 'City' }), { target: { value: tooLong(WA_FORM_LIMITS.field) } });
    save();
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'City' })).toBeInvalid());
    expect(screen.getByRole('combobox', { name: 'City' })).toHaveAccessibleDescription('This is too long.');
    expect(screen.getByRole('combobox', { name: 'Area' })).toBeValid();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it.each([
    ['there are too many tags', manyTags(WA_FORM_LIMITS.tags + 1), 'Use up to 30 tags.'],
    ['a tag after the first is too long', ['VIP', tooLong(WA_FORM_LIMITS.tag)], 'A tag takes up to 40 characters.'],
  ])('says when %s, and saves nothing', async (_case, tags, message) => {
    setup({ tags });
    save();
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Tags' })).toBeInvalid();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('the sending limits', () => {
  const values: WaSafetyFormValues = {
    daily_limit: 60,
    hourly_limit: 15,
    new_contacts_daily_limit: 30,
    min_gap_seconds: 45,
    max_gap_seconds: 120,
    send_from: '09:00',
    send_until: '21:00',
    cooldown_days: 7,
    max_consecutive_failures: 3,
    check_numbers: true,
    opt_out_keywords: ['stop'],
    opt_out_footer: 'Reply STOP to not get these messages.',
    auto_pause: true,
    sync_messages: true,
  };
  const setup = (over: Partial<WaSafetyFormValues> = {}) => {
    render(
      <LocalizationProvider dateAdapter={AdapterDateFns}>
        <WaSafetyForm initial={{ ...values, ...over }} saving={false} onSubmit={onSubmit} onCancel={vi.fn()} />
      </LocalizationProvider>,
    );
    return { save: () => fireEvent.click(screen.getByTestId('wa-safety-save')) };
  };

  it('saves an hour changed on its picker', async () => {
    const { save } = setup();
    const [hours] = within(screen.getByRole('group', { name: 'Send from' })).getAllByRole('spinbutton');
    fireEvent.focus(hours);
    fireEvent.keyDown(hours, { key: 'ArrowUp' });
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ ...values, send_from: '10:00' });
  });

  it.each([
    ['the sending hours end before they start', { send_from: '21:00', send_until: '09:00' }, 'The end must be after the start.'],
    ['an opt-out word is too long', { opt_out_keywords: ['stop', tooLong(WA_FORM_LIMITS.keyword)] }, 'This is too long.'],
    ['the line under bulk messages is too long', { opt_out_footer: tooLong(WA_FORM_LIMITS.footer) }, 'This is too long.'],
  ])('says when %s, and saves nothing', async (_case, over, message) => {
    setup(over).save();
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
