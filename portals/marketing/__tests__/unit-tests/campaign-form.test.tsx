import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { gql } from '@apollo/client';
import { GraphQLError } from 'graphql';
import { zodResolver } from '@hookform/resolvers/zod';
import type { Control } from 'react-hook-form';
import { z } from 'zod';
import type { MockedResponse } from '@apollo/client/testing';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { RhfTextField } from '@duncit/forms';
import { renderCampaigns, whereabouts } from '../campaign-testkit';
import { audienceCheckMock, campaignListsMock, campaignSettingsMock, launchCampaignMock, makeAudienceCheck, makeCampaignSettings } from '../mocks';

const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));

import CampaignWizard from '../../src/pages/campaigns/wizard/CampaignWizard';
import { NO_AUDIENCE, audienceSchema, type AudienceValue } from '../../src/pages/campaigns/wizard/audience/audience';
import { NOW, detailsShape, scheduleShape } from '../../src/pages/campaigns/wizard/schema';
import { useCampaignForm, type CampaignFormValues } from '../../src/pages/campaigns/wizard/useCampaignForm';
import { useReviewBasics } from '../../src/pages/campaigns/wizard/useReviewBasics';
import type { CampaignDevice } from '../../src/pages/campaigns/queries';
import type { CampaignSettings } from '../../src/pages/campaigns/settings/queries';

/** A channel of no console: an app message with a text of its own, as a channel's wizard makes one. */
interface Values extends CampaignFormValues {
  devices: CampaignDevice[];
  text: string;
  /** Said instead of the text. */
  quote: string;
}

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
const SAVE = gql`
  mutation SaveTestCampaign($input: TestCampaignInput!) {
    saveTestCampaign(input: $input) {
      id
    }
  }
`;

const schema = z.object({
  audience: audienceSchema(t),
  ...detailsShape(t),
  ...scheduleShape(),
  devices: z.array(z.enum(['WEB', 'ANDROID', 'IOS'])),
  text: z.string().min(3, 'Say something'),
  quote: z.string(),
});
const resolver = zodResolver(schema);
const draftFields = vi.fn((values: Values) => (values.text ? (['text'] as const) : []));

function MessageStep({ control }: Readonly<{ control: Control<Values> }>) {
  return (
    <>
      <RhfTextField control={control} name="text" label="Text" />
      <RhfTextField control={control} name="quote" label="Quote" />
    </>
  );
}

interface TestFormProps {
  initial?: Partial<Values>;
  campaignId?: string;
  note?: string;
  quiet?: boolean;
  perMinute?: (settings: CampaignSettings) => number;
}

function TestForm({ initial, campaignId, note, quiet, perMinute }: Readonly<TestFormProps>) {
  const form = useCampaignForm<Values>({
    channel: 'NOTIFICATION',
    initialValues: { ...NOW, name: '', description: '', audience: NO_AUDIENCE, devices: ['WEB', 'IOS'], text: '', quote: '', ...initial },
    resolver,
    campaignId,
    save: { mutation: SAVE, field: 'saveTestCampaign' },
    toInput: (values, id) => ({ id: id ?? null, text: values.text }),
    draft: { step: 'message', fields: draftFields },
    asks: (values) => ({ devices: values.devices }),
    places: ({ quote }) => ({ words: { field: quote ? 'quote' : 'text', step: 'message' } }),
  });
  const { control, values, setValue, finish, wizard } = form;
  const review = useReviewBasics(values, form.gate, perMinute);
  return (
    <CampaignWizard
      {...wizard}
      onSubmit={note ? () => finish(values.when, note) : wizard.onSubmit}
      title="Test campaign"
      subtitle="A test"
      steps={[
        form.audienceStep({ devices: { value: values.devices, onChange: (devices) => setValue('devices', devices) } }),
        form.detailsStep(),
        { key: 'message', label: 'Message', check: () => form.complete('text'), content: <MessageStep control={control} /> },
        form.reviewStep({
          rows: [...review.rows, { label: 'Text', value: form.getValues().text }],
          estimates: [...review.estimates, { label: 'Cost', value: `₹${review.reachable}` }],
          quiet,
          preview: <p>how it looks</p>,
        }),
      ]}
    />
  );
}

const picked: AudienceValue = { kind: 'ALL_USERS', list_id: '', exclude_list_ids: [] };
const complete: Partial<Values> = { audience: picked, name: 'Diwali offer', text: 'Pods are live' };
const everybody = makeAudienceCheck({ total: 10, reachable: 10, skips: [], accounts: 10, push: [] });

const saveMock = (onRequest: (variables: Record<string, unknown>) => void = () => undefined, id = 'c7'): MockedResponse => ({
  request: {
    query: SAVE,
    variables: (variables: Record<string, unknown>) => {
      onRequest(variables);
      return true;
    },
  },
  result: { data: { saveTestCampaign: { __typename: 'Campaign', id } } },
  maxUsageCount: 5,
});

const renderForm = (props: TestFormProps, mocks: MockedResponse[], { step = 'audience', settings = campaignSettingsMock(makeCampaignSettings({ quiet_enabled: true })) } = {}) =>
  renderCampaigns(<TestForm {...props} />, { mocks: [campaignListsMock(), settings, ...mocks], entry: `/page?step=${step}` });

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const SLOW = { timeout: 4_000 };

beforeEach(() => {
  vi.clearAllMocks();
});

describe('a channel’s form', () => {
  it('checks the audience for what the channel asks about beside it, as that is now', async () => {
    const asked = vi.fn();
    renderForm({ initial: complete }, [audienceCheckMock(everybody, { onRequest: asked })]);
    await screen.findByTestId('check-sentence', undefined, SLOW);
    expect(asked).toHaveBeenCalledWith({ channel: 'NOTIFICATION', audience: { kind: 'ALL_USERS', exclude_list_ids: [] }, devices: ['WEB', 'IOS'] });
    fireEvent.click(screen.getByRole('button', { name: 'iOS app' }));
    await waitFor(() => expect(asked).toHaveBeenLastCalledWith(expect.objectContaining({ devices: ['WEB'] })), SLOW);
  });

  it('says what it costs when it asks once more, and then saves and starts it', async () => {
    const saved = vi.fn();
    const launched = vi.fn();
    renderForm({ initial: complete, campaignId: 'c1', note: 'It costs about ₹10.' }, [audienceCheckMock(everybody), saveMock(saved), launchCampaignMock(undefined, { onRequest: launched })], { step: 'review' });
    await waitFor(() => expect(screen.getByTestId('review-estimates')).toHaveTextContent('₹10Cost'), SLOW);
    expect(screen.getByText('how it looks')).toBeInTheDocument();
    press('Send now');
    const dialog = await screen.findByRole('dialog', { name: 'Send to 10 people?' });
    expect(dialog).toHaveTextContent('“Diwali offer” starts going out now to 10 people. It costs about ₹10.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send now' }));
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/app/notifications/c7'));
    expect(saved).toHaveBeenCalledWith({ input: { id: 'c1', text: 'Pods are live' } });
    expect(launched).toHaveBeenCalledWith({ channel: 'NOTIFICATION', id: 'c7', schedule: { when: 'NOW' } });
  });

  it('keeps half a message from the step the channel says, held to what the channel says of it now', async () => {
    const saved = vi.fn();
    renderForm({ initial: { ...complete, text: '' }, campaignId: 'c1' }, [audienceCheckMock(everybody, { delay: 10_000 }), saveMock(saved)], { step: 'message' });
    await screen.findByTestId('campaign-step-message');
    // Nothing is typed, so nothing of it is wrong yet; and the check has not answered, which a draft does not wait for.
    press('Save as draft');
    await waitFor(() => expect(saved).toHaveBeenCalledWith({ input: { id: 'c1', text: '' } }));
    expect(draftFields).toHaveBeenLastCalledWith(expect.objectContaining({ text: '' }));
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Draft saved.'));
  });

  it('does not keep what is wrong', async () => {
    const saved = vi.fn();
    renderForm({ initial: { ...complete, text: 'ab' }, campaignId: 'c1' }, [audienceCheckMock(everybody), saveMock(saved)], { step: 'message' });
    await screen.findByTestId('campaign-step-message');
    press('Save as draft');
    expect(await screen.findByText('Say something')).toBeInTheDocument();
    expect(saved).not.toHaveBeenCalled();
  });

  it('offers no draft from the other steps', async () => {
    renderForm({ initial: complete, campaignId: 'c1' }, [audienceCheckMock(everybody)], { step: 'details' });
    await screen.findByTestId('campaign-step-details');
    expect(screen.queryByRole('button', { name: 'Save as draft' })).not.toBeInTheDocument();
  });

  it('waits for quiet hours unless the channel does not', async () => {
    const first = renderForm({ initial: complete, campaignId: 'c1' }, [audienceCheckMock(everybody)], { step: 'review' });
    expect(await screen.findByText(/Quiet hours are on/)).toBeInTheDocument();
    first.unmount();
    renderForm({ initial: complete, campaignId: 'c1', quiet: false }, [audienceCheckMock(everybody)], { step: 'review' });
    await screen.findByTestId('campaign-step-review');
    expect(screen.queryByText(/Quiet hours are on/)).not.toBeInTheDocument();
  });
});

describe('a channel’s last look', () => {
  const some = makeAudienceCheck({ total: 1_000, reachable: 912, skips: [], accounts: 1_000, push: [] });

  it('opens with what it is called, who it is for and how many of them get it', async () => {
    renderForm(
      { initial: { ...complete, description: '', audience: { kind: 'LIST', list_id: 'l1', exclude_list_ids: ['l2'] } }, campaignId: 'c1' },
      [audienceCheckMock(some)],
      { step: 'review' },
    );
    await waitFor(() => expect(screen.getByTestId('review-estimates')).toHaveTextContent('912People who get it88Left out'), SLOW);
    const rows = screen.getByTestId('review-rows');
    expect(rows).toHaveTextContent('Campaign nameDiwali offer');
    expect(rows).toHaveTextContent('Description—');
    expect(rows).toHaveTextContent('AudiencePune regulars');
    expect(rows).toHaveTextContent('Leave out these listsGoa weekenders');
    expect(rows).toHaveTextContent('TextPods are live');
    // Nothing is sent one at a time here, so there is no time it takes.
    expect(screen.queryByText('Time to send')).not.toBeInTheDocument();
    expect(screen.queryByText('Added by hand')).not.toBeInTheDocument();
  });

  it('says how many of them were added by hand', async () => {
    renderForm({ initial: complete, campaignId: 'c1' }, [audienceCheckMock({ ...some, forced: 3 })], { step: 'review' });
    await waitFor(() => expect(screen.getByTestId('review-estimates')).toHaveTextContent('912People who get it88Left out3Added by hand'), SLOW);
  });

  it('says how long it takes at the pace the settings allow', async () => {
    renderForm({ initial: complete, campaignId: 'c1', perMinute: (settings) => settings.app_per_minute }, [audienceCheckMock(some)], {
      step: 'review',
      settings: campaignSettingsMock(makeCampaignSettings({ app_per_minute: 100 })),
    });
    await waitFor(() => expect(screen.getByTestId('review-estimates')).toHaveTextContent('About 10 minutesTime to send'), SLOW);
  });

  it('does not guess how long it takes before the settings are read', async () => {
    renderForm({ initial: complete, campaignId: 'c1', perMinute: (settings) => settings.app_per_minute }, [audienceCheckMock(some)], {
      step: 'review',
      settings: campaignSettingsMock(makeCampaignSettings(), { delay: 10_000 }),
    });
    await waitFor(() => expect(screen.getByTestId('review-estimates')).toHaveTextContent('912People who get it'), SLOW);
    expect(screen.getByTestId('review-estimates')).toHaveTextContent('—Time to send');
  });
});

describe('what the server refuses', () => {
  const SAID = 'Not like this';
  const refusedMock = (field?: unknown): MockedResponse => ({
    request: { query: SAVE, variables: () => true },
    result: { errors: [new GraphQLError(SAID, { extensions: { code: 'BAD_USER_INPUT', field } })] },
  });

  const agree = async (label: string) => {
    press(label);
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: label }));
  };
  const send = async (mocks: MockedResponse[], initial: Partial<Values> = {}, label = 'Send now') => {
    renderForm({ initial: { ...complete, ...initial }, campaignId: 'c1' }, [audienceCheckMock(everybody), ...mocks], { step: 'review' });
    await waitFor(() => expect(screen.getByTestId('review-estimates')).toHaveTextContent('₹10Cost'), SLOW);
    await agree(label);
  };

  it.each([
    ['notification.text', 'message'],
    ['words', 'message'],
    ['audience', 'audience'],
    ['exclude_list_ids', 'audience'],
    ['name', 'details'],
    ['description', 'details'],
  ])('in %s is said on its field, on the step that stands on, and at the foot of the page', async (field, step) => {
    await send([refusedMock(field)]);
    expect(await screen.findByTestId(`campaign-step-${step}`)).toBeInTheDocument();
    expect(whereabouts()).toBe(`/page?step=${step}`);
    expect(screen.getAllByText(SAID)).toHaveLength(2);
  });

  it('is said on the field its channel keeps it in now', async () => {
    await send([refusedMock('words')], { quote: 'A quote' });
    await screen.findByTestId('campaign-step-message');
    expect(await screen.findByRole('textbox', { name: 'Quote' })).toHaveAccessibleDescription(SAID);
    expect(screen.getByRole('textbox', { name: 'Text' })).not.toHaveAccessibleDescription(SAID);
  });

  it('in its time is said under that, and opens nothing else', async () => {
    await send([refusedMock('schedule')], { when: 'LATER', at: '2030-12-12T04:30:00.000Z' }, 'Schedule');
    await waitFor(() => expect(screen.getAllByText(SAID)).toHaveLength(2));
    expect(screen.getByTestId('campaign-step-review')).toBeInTheDocument();
    expect(whereabouts()).toBe('/page?step=review');
  });

  it.each([[undefined], ['notification'], ['campaign'], ['toString'], [7]])('over %s, which is none of its fields, is said at the foot only', async (field) => {
    await send([refusedMock(field)]);
    expect(await screen.findByText(SAID)).toBeInTheDocument();
    expect(screen.getAllByText(SAID)).toHaveLength(1);
    expect(screen.getByTestId('campaign-step-review')).toBeInTheDocument();
  });

  it('when it was to start is said the same way as when it was to be kept', async () => {
    await send([saveMock(), launchCampaignMock(undefined, { failWith: 'Nobody can be reached', failOn: 'audience' })]);
    expect(await screen.findByTestId('campaign-step-audience')).toBeInTheDocument();
    expect(screen.getAllByText('Nobody can be reached')).toHaveLength(2);
  });

  it('of half a message is said where it was written, with the field in focus', async () => {
    renderForm({ initial: complete, campaignId: 'c1' }, [audienceCheckMock(everybody), refusedMock('notification.text')], { step: 'message' });
    await screen.findByTestId('campaign-step-message');
    press('Save as draft');
    await waitFor(() => expect(screen.getAllByText(SAID)).toHaveLength(2));
    expect(screen.getByRole('textbox', { name: 'Text' })).toHaveFocus();
    expect(whereabouts()).toBe('/page?step=message');
  });

  it('goes once it is written otherwise, and can be tried again', async () => {
    const saved = vi.fn();
    await send([refusedMock('text'), saveMock(saved), launchCampaignMock()]);
    const text = await screen.findByRole('textbox', { name: 'Text' });
    fireEvent.change(text, { target: { value: 'Other words' } });
    fireEvent.blur(text);
    await waitFor(() => expect(text).not.toHaveAccessibleDescription(SAID));
    press('Next');
    await screen.findByTestId('campaign-step-review');
    await agree('Send now');
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/app/notifications/c7'));
    expect(saved).toHaveBeenCalledWith({ input: { id: 'c1', text: 'Other words' } });
  });
});
