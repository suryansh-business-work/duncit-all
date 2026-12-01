import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../../../../../__tests__/testkit';
import { importFollowersErrorMock, importFollowersMock, makeFollowerAccount } from '../../../../../__tests__/mocks';
import { FILE_ROWS_MAX, FollowerFileForm, ImportDialog, fileName, followerFileInput, followerFileSchema, mergeFiles, parseFollowersFile } from '.';
import { usernameOf } from './parse-file';

const dialogsMock = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notify: dialogsMock.notify }));

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const BYTE_ORDER_MARK = String.fromCodePoint(0xfeff);
const IG = makeFollowerAccount();
const X = makeFollowerAccount({ id: 'sa2', name: 'Duncit X', platform: 'X' });
const YT = makeFollowerAccount({ id: 'sa3', name: 'Duncit TV', platform: 'YOUTUBE' });

const entry = (value: string, timestamp?: number) => ({ title: '', media_list_data: [], string_list_data: [{ href: `https://www.instagram.com/${value}`, value, timestamp }] });
const json = (value: unknown) => JSON.stringify(value);
const file = (content: string, name = 'followers_1.json') => new File([content], name);
const choose = (...files: File[]) => fireEvent.change(screen.getByTestId('follower-file-input'), { target: { files } });
const submit = () => fireEvent.click(screen.getByTestId('follower-file-submit'));

afterEach(() => vi.clearAllMocks());

describe('a username', () => {
  it.each([
    ['asha.k', 'asha.k'],
    [' @Asha.K ', 'Asha.K'],
    ['https://www.instagram.com/asha.k/', 'asha.k'],
    ['https://www.threads.com/@asha', 'asha'],
    ['https://www.instagram.com/', ''],
    ['https://', ''],
    ['two words', ''],
    ['', ''],
  ])('%s is read as "%s"', (raw, username) => {
    expect(usernameOf(raw)).toBe(username);
  });
});

describe('Instagram’s export', () => {
  it('gives each follower with when they followed', () => {
    expect(parseFollowersFile('followers_1.JSON', json([entry('asha', 1_767_312_000), entry('ravi')]))).toEqual({
      rows: [{ username: 'asha', followed_at: '2026-01-02T00:00:00.000Z' }, { username: 'ravi' }],
      skipped: 0,
      problem: null,
    });
  });

  it('is read whichever way Instagram wrapped it, and wherever it put the username', () => {
    const items = [
      { title: 'mia', string_list_data: [] },
      { string_list_data: [{ href: 'https://www.instagram.com/_u/zoe' }] },
      { string_list_data: ['not a link'] },
      { string_list_data: 'not a list' },
      'not an entry',
    ];
    expect(parseFollowersFile('f.json', json({ version: 1, relationships_followers: items }))).toEqual({ rows: [{ username: 'mia' }, { username: 'zoe' }], skipped: 3, problem: null });
  });

  it.each([
    ['the list of accounts you follow', json({ relationships_following: [entry('asha')] }), 'FOLLOWING'],
    ['another file of the export', json({ relationships_blocked_users: [entry('asha')] }), 'UNREADABLE'],
    ['something that is no list', json('hello'), 'UNREADABLE'],
    ['something that is no JSON', '{', 'UNREADABLE'],
    ['a list of nobody', json([]), 'EMPTY'],
    ['a list that names nobody', json([{}]), 'EMPTY'],
    ['an empty file', '  ', 'EMPTY'],
  ])('is refused when it is %s', (_what, content, problem) => {
    expect(parseFollowersFile('f.json', content)).toEqual({ rows: [], skipped: 0, problem });
  });
});

describe('a list of usernames', () => {
  it('is a username a line, with or without @ and a byte order mark', () => {
    expect(parseFollowersFile('list.txt', BYTE_ORDER_MARK + 'asha\n@ravi\n\ntwo words\n')).toEqual({ rows: [{ username: 'asha' }, { username: 'ravi' }], skipped: 1, problem: null });
  });

  it('is read by its header when it has one, in any order and any case', () => {
    expect(parseFollowersFile('list.csv', 'Followed on,Full name,Username\n2026-01-02,"Kumar, Asha",asha\nsoon,,ravi\n2026-01-03\n')).toEqual({
      rows: [{ username: 'asha', name: 'Kumar, Asha', followed_at: '2026-01-02T00:00:00.000Z' }, { username: 'ravi' }],
      skipped: 1,
      problem: null,
    });
  });

  it('with a header and nothing under it, or nothing at all, is empty', () => {
    expect(parseFollowersFile('list.csv', 'username\n').problem).toBe('EMPTY');
    expect(parseFollowersFile('list.csv', ',\n,').problem).toBe('EMPTY');
  });
});

describe('several files', () => {
  it('are one list, and the first that cannot be used says so', () => {
    const one = parseFollowersFile('a.txt', 'asha');
    const two = parseFollowersFile('b.txt', 'ravi\ntwo words');
    expect(mergeFiles([one, two])).toEqual({ rows: [{ username: 'asha' }, { username: 'ravi' }], skipped: 1, problem: null });
    expect(mergeFiles([one, parseFollowersFile('c.json', '{')]).problem).toBe('UNREADABLE');
    expect(mergeFiles([]).problem).toBe('EMPTY');
  });
});

describe('followerFileSchema', () => {
  const schema = followerFileSchema(t);
  const messages = (over: Record<string, unknown>) => {
    const result = schema.safeParse({ account_id: 'sa1', files: { rows: [{ username: 'asha' }], skipped: 0, problem: null, names: ['a.txt'] }, whole_list: false, ...over });
    return result.success ? '' : result.error.issues.map((issue) => issue.message).join(' ');
  };

  it('asks for an account and a file that can be used', () => {
    expect(messages({})).toBe('');
    expect(messages({ account_id: '' })).toBe('marketing.followers.fileAccountRequired');
    expect(messages({ files: null })).toBe('marketing.followers.fileRequired');
    expect(messages({ files: { rows: [], skipped: 0, problem: 'FOLLOWING', names: [] } })).toBe('marketing.followers.fileFollowing');
    const rows = Array.from({ length: FILE_ROWS_MAX + 1 }, (_, n) => ({ username: `u${n}` }));
    expect(messages({ files: { rows, skipped: 0, problem: null, names: [] } })).toBe(`marketing.followers.fileTooMany:{"max":${FILE_ROWS_MAX}}`);
  });

  it('is sent as the server takes it, with the files’ names cut to what the log keeps', () => {
    expect(followerFileInput({ account_id: 'sa1', files: null, whole_list: true })).toEqual({ account_id: 'sa1', file_name: '', whole_list: true, rows: [] });
    expect(fileName(['a.json', 'b.json'])).toBe('a.json, b.json');
    expect(fileName(['x'.repeat(300)])).toHaveLength(200);
  });
});

describe('FollowerFileForm', () => {
  const renderForm = (over: Partial<Parameters<typeof FollowerFileForm>[0]> = {}) => {
    const props = { accounts: [IG, X], accountId: 'sa1', busy: false, serverError: null, onSubmit: vi.fn(async () => undefined), onCancel: vi.fn(), ...over };
    renderWithProviders(<FollowerFileForm {...props} />);
    return props;
  };

  it('asks for a file, says what it read and what it left out, and sends it', async () => {
    const { onSubmit } = renderForm();
    expect(screen.getByTestId('follower-file-read')).toHaveTextContent('No file chosen');
    submit();
    expect(await screen.findByText('Choose a file first.')).toBeInTheDocument();
    choose(file(json([entry('asha'), {}])), file(json([entry('ravi')]), 'followers_2.json'));
    expect(await screen.findByText('2 followers read from followers_1.json, followers_2.json')).toBeInTheDocument();
    expect(screen.getByText('1 line had no username and is left out.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: 'This is every follower of the account' }));
    submit();
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({ account_id: 'sa1', file_name: 'followers_1.json, followers_2.json', whole_list: true, rows: [{ username: 'asha' }, { username: 'ravi' }] })
    );
  });

  it('groups a long list’s number as the locale writes it', async () => {
    renderForm();
    choose(file(Array.from({ length: 1930 }, (_, n) => `person${n}`).join('\n'), 'list.txt'));
    expect(await screen.findByText('1,930 followers read from list.txt')).toBeInTheDocument();
  });

  it('says what is wrong with a file instead of sending it, and takes another', async () => {
    const { onSubmit } = renderForm();
    choose(file(json({ relationships_following: [entry('asha')] }), 'following.json'));
    expect(await screen.findByText('This is the list of accounts you follow. Choose a followers file.')).toBeInTheDocument();
    expect(screen.getByTestId('follower-file-read')).toHaveTextContent('following.json');
    submit();
    expect(onSubmit).not.toHaveBeenCalled();
    choose(file('asha', 'list.txt'));
    expect(await screen.findByText('1 follower read from list.txt')).toBeInTheDocument();
  });

  it('says a file that cannot be opened cannot be read, and leaves the choice alone when none is picked', async () => {
    renderForm();
    const broken = file('asha', 'list.txt');
    vi.spyOn(broken, 'text').mockRejectedValue(new Error('gone'));
    choose(broken);
    expect(await screen.findByText('This file could not be read.')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('follower-file-input'), { target: { files: null } });
    expect(screen.getByTestId('follower-file-read')).toHaveTextContent('list.txt');
  });

  it('opens the file picker from its button', () => {
    renderForm();
    const open = vi.spyOn(screen.getByTestId('follower-file-input'), 'click');
    fireEvent.click(screen.getByRole('button', { name: 'Choose files' }));
    expect(open).toHaveBeenCalled();
  });

  it('tells how to get Instagram’s file for an Instagram account only', async () => {
    renderForm();
    expect(screen.getByTestId('follower-file-how')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Account' }));
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Duncit X · X' }));
    await waitFor(() => expect(screen.queryByTestId('follower-file-how')).not.toBeInTheDocument());
  });

  it('shows the server’s refusal, and can be left', () => {
    const { onCancel } = renderForm({ serverError: 'Already being updated' });
    expect(screen.getByTestId('follower-file-error')).toHaveTextContent('Already being updated');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
  });
});

describe('ImportDialog', () => {
  const input = { account_id: 'sa1', file_name: 'list.txt', whole_list: false, rows: [{ username: 'asha' }] };
  const renderDialog = async (mocks: MockedResponse[]) => {
    const props = { accounts: [IG, X, YT], accountId: 'sa1', onClose: vi.fn(), onAdded: vi.fn() };
    renderWithProviders(<ImportDialog {...props} />, { mocks });
    choose(file('asha', 'list.txt'));
    await screen.findByText('1 follower read from list.txt');
    submit();
    return props;
  };

  it('adds them, says how many are new, and closes', async () => {
    const { onAdded, onClose } = await renderDialog([importFollowersMock(input, { found: 1930, added: 12 })]);
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('12 new, 1,930 in the file.', 'success'));
    expect(onAdded).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('counts none when the server did not say', async () => {
    await renderDialog([importFollowersMock(input, null)]);
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('0 new, 0 in the file.', 'success'));
  });

  it('keeps the server’s refusal and the file', async () => {
    const { onAdded } = await renderDialog([importFollowersErrorMock(input, 'Already being updated')]);
    expect(await screen.findByTestId('follower-file-error')).toHaveTextContent('Already being updated');
    expect(screen.getByTestId('follower-file-read')).toHaveTextContent('list.txt');
    expect(onAdded).not.toHaveBeenCalled();
  });

  it('is not offered for YouTube', async () => {
    renderWithProviders(<ImportDialog accounts={[IG, YT]} accountId="sa1" onClose={vi.fn()} onAdded={vi.fn()} />);
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Account' }));
    expect(within(await screen.findByRole('listbox')).getAllByRole('option').map((option) => option.textContent)).toEqual(['Duncit IG · Instagram']);
  });
});
