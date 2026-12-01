import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter } from 'react-router';
import BulkSendDialog from '@/pages/user-leads/send/BulkSendDialog';
import { WA_CREATE_BROADCAST, WA_PREVIEW_BROADCAST, type BroadcastPreview } from '@/pages/user-leads/waLeads.gql';
import { opsMock, preview } from '../fixtures/waLeads';
import { accountsMock, twoAccounts } from '../whatsapp/fixtures';

const { notifySuccess } = vi.hoisted(() => ({ notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notifySuccess }));
// File upload and AI writing are tested on their own.
vi.mock('@/components/wa-shared/WaMediaField', () => ({ default: () => <div data-testid="media-field" /> }));
vi.mock('@/components/wa-shared/WaAiWriteDialog', () => ({ default: () => null }));

const selection = { all_matching: true, query: { list_id: 'm1' } };
const message = { name: 'Diwali walk', kind: 'TEXT', text: 'Hi {{name|there}}', media_url: '', file_name: '', mime_type: '' };

const previewMock = (over: Partial<BroadcastPreview> = {}): MockedResponse => {
  const data = preview(over);
  return {
    request: { query: WA_PREVIEW_BROADCAST, variables: { selection, text: message.text, account_id: null } },
    maxUsageCount: Number.POSITIVE_INFINITY,
    result: {
      data: {
        waPreviewBroadcast: { __typename: 'WaBroadcastPreview', ...data, sample: data.sample.map((item) => ({ __typename: 'WaBroadcastSample', ...item })) },
      },
    },
  };
};
const createMock = (start: boolean, result: MockedResponse['result']): MockedResponse => ({
  request: { query: WA_CREATE_BROADCAST, variables: { input: { ...message, selection, start } } },
  result,
});
const created = (status: string) => vi.fn(() => ({ data: { waCreateBroadcast: { __typename: 'WaBroadcast', id: 'b9', status } } }));

const open = (mocks: MockedResponse[] = [previewMock()], health = 'OK', accounts = accountsMock()) => {
  const onClose = vi.fn();
  const onCreated = vi.fn();
  const tree = (picked: object, count: number) => (
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[...mocks, opsMock(health), accounts]}>
      <MemoryRouter>
        <BulkSendDialog open selection={picked} count={count} onClose={onClose} onCreated={onCreated} />
      </MemoryRouter>
    </MockedProvider>
  );
  const { rerender } = render(tree(selection, 12));
  return { onClose, onCreated, changeAudience: () => rerender(tree({ ids: ['someone-else'] }, 1)) };
};
const next = () => fireEvent.click(screen.getByRole('button', { name: 'Next' }));
const write = async () => {
  fireEvent.change(screen.getByRole('textbox', { name: /^Name of this bulk send/ }), { target: { value: message.name } });
  fireEvent.change(screen.getByRole('textbox', { name: /^Message/ }), { target: { value: message.text } });
  next();
};
const toConfirm = async () => {
  await write();
  await screen.findByTestId('wa-preview-eligible');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled());
  next();
};
const agree = () => fireEvent.click(screen.getByRole('checkbox', { name: /These people agreed to hear from us/ }));
const start = () => screen.getByRole('button', { name: 'Start sending to 9' });

beforeEach(() => {
  notifySuccess.mockClear();
});

describe('the account a bulk send goes out from', () => {
  it('is the first connected one, unless another is picked', async () => {
    const seen = vi.fn((_variables: Record<string, unknown>) => true);
    const checked: MockedResponse = { ...previewMock(), request: { query: WA_PREVIEW_BROADCAST, variables: seen } };
    const saved = vi.fn((_variables: Record<string, unknown>) => true);
    const create: MockedResponse = {
      request: { query: WA_CREATE_BROADCAST, variables: saved },
      result: { data: { waCreateBroadcast: { __typename: 'WaBroadcast', id: 'b9', status: 'DRAFT' } } },
    };
    const { onCreated } = open([checked, create], 'OK', accountsMock(twoAccounts()));
    const picker = await screen.findByRole('combobox', { name: 'Send from' });
    expect(picker).toHaveTextContent('The first connected account');
    fireEvent.mouseDown(picker);
    fireEvent.click(await screen.findByRole('option', { name: 'Meera (+919800000002)' }));
    await toConfirm();
    expect(seen).toHaveBeenLastCalledWith({ selection, text: message.text, account_id: 'a1' });
    fireEvent.click(await screen.findByRole('button', { name: 'Save as draft' }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('b9'));
    expect(saved).toHaveBeenCalledWith({ input: { ...message, selection, start: false, account_id: 'a1' } });
  });

  it('is not asked about while only one is connected', async () => {
    open();
    expect(await screen.findByRole('textbox', { name: /^Name of this bulk send/ })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Send from' })).toBeNull();
  });
});

describe('the bulk send wizard', () => {
  it('does not check anything until there is a name and a message', async () => {
    open();
    expect(screen.getByText('Send a message to 12 leads')).toBeInTheDocument();
    next();
    expect(await screen.findByText('Enter a name.')).toBeInTheDocument();
    expect(screen.queryByTestId('wa-preview-eligible')).toBeNull();
  });

  it('says who gets it, who is left out and why, how long it takes, and how it reads', async () => {
    open();
    await write();
    expect(await screen.findByTestId('wa-preview-eligible')).toHaveTextContent('9');
    expect(screen.getByTestId('wa-preview-blocked')).toHaveTextContent('3');
    expect(screen.getByTestId('wa-preview-first')).toHaveTextContent('6');
    expect(screen.getByText(/about 30 messages go out a day, so this takes about a day./)).toBeInTheDocument();
    const out = within(screen.getByTestId('wa-left-out'));
    expect(out.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Asked not to be messaged: 2', 'Flagged do not include in campaigns: 1']);
    expect(screen.getByTestId('wa-send-warnings')).toHaveTextContent('Most of these people never wrote to this number');
    expect(screen.getByTestId('wa-send-sample')).toHaveTextContent('Asha Rao · +919876543210');
    expect(screen.getByTestId('wa-send-sample')).toHaveTextContent('Hi Asha Rao, join our walk');
  });

  it('cannot go on when nobody would get it', async () => {
    open([previewMock({ eligible: 0, blocked: 12, warnings: [], sample: [] })]);
    await write();
    expect(await screen.findByText('Nobody would get this message. Change who is selected.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    expect(screen.queryByTestId('wa-send-warnings')).toBeNull();
    expect(screen.queryByText(/messages go out a day/)).toBeNull();
  });

  it('says how many days a large audience takes', async () => {
    open([previewMock({ eligible: 300, days: 10 })]);
    await write();
    expect(await screen.findByText(/this takes about 10 days./)).toBeInTheDocument();
  });

  it('shows why the check failed, and cannot go on', async () => {
    open([{ request: { query: WA_PREVIEW_BROADCAST, variables: () => true }, result: { errors: [new GraphQLError('No lead matches this selection.')] } }]);
    await write();
    expect(await screen.findByText('No lead matches this selection.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  it('starts only after the person says these people agreed', async () => {
    const answer = created('RUNNING');
    const { onClose, onCreated } = open([previewMock(), createMock(true, answer)]);
    await toConfirm();
    expect(screen.getByText('“Diwali walk” will be sent to 9 people.')).toBeInTheDocument();
    expect(start()).toBeDisabled();
    agree();
    fireEvent.click(start());
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('b9'));
    expect(answer).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(notifySuccess).toHaveBeenCalledWith('The bulk send has started.');
  });

  it('saves a draft without that word, because nothing is sent', async () => {
    const answer = created('DRAFT');
    const { onCreated } = open([previewMock(), createMock(false, answer)]);
    await toConfirm();
    fireEvent.click(screen.getByRole('button', { name: 'Save as draft' }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('b9'));
    expect(notifySuccess).toHaveBeenCalledWith('Saved as a draft. Nothing is sent yet.');
  });

  it('cannot start while the number must stop sending, but can keep a draft', async () => {
    open(undefined, 'STOP');
    await toConfirm();
    expect(await screen.findByText(/Sending is stopped right now/)).toBeInTheDocument();
    agree();
    expect(start()).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save as draft' })).toBeEnabled();
  });

  it('stays open with the reason when the server refuses to start', async () => {
    const { onClose, onCreated } = open([previewMock(), createMock(true, { errors: [new GraphQLError('Connect the WhatsApp number first, then start the bulk send.')] })]);
    await toConfirm();
    agree();
    fireEvent.click(start());
    expect(await screen.findByText('Connect the WhatsApp number first, then start the bulk send.')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(onCreated).not.toHaveBeenCalled();
  });

  it('does nothing when the server answers with no bulk send', async () => {
    const answer = vi.fn(() => ({ data: { waCreateBroadcast: null } }));
    const { onCreated } = open([previewMock(), createMock(false, answer)]);
    await toConfirm();
    fireEvent.click(screen.getByRole('button', { name: 'Save as draft' }));
    await waitFor(() => expect(answer).toHaveBeenCalledTimes(1));
    expect(onCreated).not.toHaveBeenCalled();
  });

  it('stays open and claims nothing when the server answers with nothing', async () => {
    const answer = vi.fn(() => ({ data: null }));
    const { onClose, onCreated } = open([previewMock(), createMock(false, answer)]);
    await toConfirm();
    fireEvent.click(screen.getByRole('button', { name: 'Save as draft' }));
    await waitFor(() => expect(answer).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save as draft' })).toBeEnabled());
    expect(notifySuccess).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(onCreated).not.toHaveBeenCalled();
  });

  it('keeps the message on the way back, and asks for the word again after a change', async () => {
    open();
    await toConfirm();
    agree();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByTestId('wa-preview-eligible')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('textbox', { name: /^Message/ })).toHaveValue(message.text);
    await toConfirm();
    expect(screen.getByRole('checkbox', { name: /These people agreed/ })).not.toBeChecked();
  });

  it('writes to the people that were checked, whatever the table behind it does', async () => {
    const answer = created('DRAFT');
    const { changeAudience, onCreated } = open([previewMock(), createMock(false, answer)]);
    changeAudience();
    expect(screen.getByText('Send a message to 12 leads')).toBeInTheDocument();
    await toConfirm();
    fireEvent.click(screen.getByRole('button', { name: 'Save as draft' }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('b9'));
  });

  it('is not thrown away by a click beside it, only by Cancel', async () => {
    const { onClose } = open();
    const backdrop = document.querySelector('.MuiDialog-container') as HTMLElement;
    fireEvent.mouseDown(backdrop);
    fireEvent.click(backdrop);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape', () => {
    const { onClose } = open();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
