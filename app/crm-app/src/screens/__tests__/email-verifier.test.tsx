import * as DocumentPicker from 'expo-document-picker';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { useJobsStore } from '@/features/background-jobs/jobsStore';
import { readFileBase64 } from '@/features/leads-list/readFileBase64';
import { CrmAppBackgroundJobsDocument } from '@/graphql/backgroundJobs';
import {
  CrmAppEmailVerificationsDocument,
  CrmAppVerifyEmailDocument,
  CrmAppVerifyEmailsBulkDocument,
} from '@/graphql/emailVerification';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { EmailVerifierScreen } from '../email-verifier/EmailVerifierScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
jest.mock('@/features/leads-list/readFileBase64', () => ({ readFileBase64: jest.fn() }));

const request = gqlRequest as jest.Mock;
const RESULT = {
  id: 'e1',
  email: 'asha@gmial.com',
  status: 'RISKY',
  is_valid_syntax: true,
  accepts_mail: true,
  is_deliverable: false,
  is_catch_all: true,
  is_disposable: false,
  is_role_account: false,
  suggestion: 'asha@gmail.com',
  created_at: '2026-11-25T10:00:00.000Z',
};

const HISTORY = [
  {
    id: 'e0',
    email: 'old@duncit.con',
    status: 'VERIFIED',
    suggestion: 'old@duncit.com',
    source: 'BULK',
    checked_by: 'priya@duncit.com',
    created_at: '2026-11-25T10:00:00.000Z',
  },
  {
    id: 'e2',
    email: 'plain@duncit.com',
    status: 'UNKNOWN',
    suggestion: '',
    source: 'SINGLE',
    checked_by: '',
    created_at: '',
  },
];
let jobs: object[] = [];
let bulk: () => unknown = () => ({ crmVerifyEmailsBulk: { id: 'j1', total: 2 } });
const serve = (verify: () => unknown = () => ({ crmVerifyEmail: RESULT })) =>
  request.mockImplementation(async (doc: unknown) => {
    if (doc === CrmAppVerifyEmailsBulkDocument) return bulk();
    if (doc === CrmAppBackgroundJobsDocument) return { myBackgroundJobs: jobs };
    if (doc === CrmAppVerifyEmailDocument) return verify();
    if (doc === CrmAppEmailVerificationsDocument) {
      return {
        crmEmailVerificationsTable: {
          total: 2,
          rows: HISTORY,
        },
      };
    }
    throw new Error('unexpected operation');
  });
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);

const pick = DocumentPicker.getDocumentAsync as jest.Mock;
const picked = () =>
  pick.mockResolvedValue({
    canceled: false,
    assets: [{ name: 'leads.csv', uri: 'file:///leads.csv' }],
  });
const upload = () => act(async () => fireEvent.press(screen.getByTestId('email-bulk-upload')));

beforeEach(() => {
  jest.clearAllMocks();
  jobs = [];
  bulk = () => ({ crmVerifyEmailsBulk: { id: 'j1', total: 2 } });
  (readFileBase64 as jest.Mock).mockResolvedValue('ZW1haWw=');
  useJobsStore.setState({ jobs: [], notice: null });
  serve();
});

describe('EmailVerifierScreen', () => {
  it('checks an address and shows the verdict, the facts and a suggested spelling', async () => {
    renderWithTheme(<EmailVerifierScreen />);
    fireEvent.changeText(screen.getByTestId('email-verify-email'), ' asha@gmial.com ');
    await act(async () => fireEvent.press(screen.getByTestId('email-verify-submit')));
    expect(callsTo(CrmAppVerifyEmailDocument)[0]?.[1]).toEqual({ email: 'asha@gmial.com' });
    expect(screen.getByTestId('email-verify-result')).toBeOnTheScreen();
    expect(screen.getByText('Risky')).toBeOnTheScreen();
    expect(screen.getByText(/Mailbox exists: No/)).toBeOnTheScreen();
    expect(screen.getByTestId('email-verify-suggestion')).toHaveTextContent(/asha@gmail\.com/);
  });

  it('refuses a malformed address before asking the server', async () => {
    renderWithTheme(<EmailVerifierScreen />);
    fireEvent.changeText(screen.getByTestId('email-verify-email'), 'asha@');
    await act(async () => fireEvent.press(screen.getByTestId('email-verify-submit')));
    expect(screen.getByTestId('email-verify-email-error')).toBeOnTheScreen();
    expect(callsTo(CrmAppVerifyEmailDocument)).toHaveLength(0);
  });

  it('says why a check failed', async () => {
    serve(() => {
      throw new Error('The verifier is not configured');
    });
    renderWithTheme(<EmailVerifierScreen />);
    fireEvent.changeText(screen.getByTestId('email-verify-email'), 'asha@duncit.com');
    await act(async () => fireEvent.press(screen.getByTestId('email-verify-submit')));
    expect(screen.getByTestId('email-verify-error')).toHaveTextContent(
      'The verifier is not configured',
    );
  });

  it('lists past checks with the typo fix, how and by whom they were checked, and searches them', async () => {
    renderWithTheme(<EmailVerifierScreen />);
    expect(await screen.findByText('old@duncit.con', {}, { timeout: 2000 })).toBeOnTheScreen();
    expect(callsTo(CrmAppEmailVerificationsDocument)[0]?.[1].query).toMatchObject({
      search: null,
      page: 1,
      page_size: 25,
      sort_by: null,
      filters: [],
    });
    expect(screen.getByText('Did you mean old@duncit.com?')).toBeOnTheScreen();
    expect(screen.getByText(/^Bulk CSV · Checked by: priya@duncit\.com · /)).toBeOnTheScreen();
    // Nobody and no date recorded: only how it was checked.
    expect(screen.getByText('Single')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('email-verify-search'), 'old');
    await waitFor(
      () => expect(callsTo(CrmAppEmailVerificationsDocument).at(-1)?.[1].query.search).toBe('old'),
      {
        timeout: 2000,
      },
    );
  });
});

describe('EmailVerifierScreen — sort and filters', () => {
  it('sorts and filters the history on the server, and reads it again when pulled down', async () => {
    renderWithTheme(<EmailVerifierScreen />);
    await screen.findByText('old@duncit.con', {}, { timeout: 2000 });
    const lastQuery = () => callsTo(CrmAppEmailVerificationsDocument).at(-1)?.[1].query;
    fireEvent.press(screen.getByTestId('email-verify-sort'));
    expect(screen.queryByTestId('email-verify-sort-sheet-checked_by')).toBeNull();
    fireEvent.press(screen.getByTestId('email-verify-sort-sheet-status'));
    await waitFor(() => expect(lastQuery()).toMatchObject({ sort_by: 'status', sort_dir: 'asc' }));
    fireEvent.press(screen.getByTestId('email-verify-sort-sheet-close'));
    fireEvent.press(screen.getByTestId('email-verify-filters'));
    expect(screen.queryByTestId('email-verify-filter-checked_by-value')).toBeNull();
    fireEvent.press(screen.getByTestId('email-verify-filter-status-INVALID'));
    fireEvent.press(screen.getByTestId('email-verify-filter-status-RISKY'));
    fireEvent.press(screen.getByTestId('email-verify-filter-source-BULK'));
    await act(async () => fireEvent.press(screen.getByTestId('email-verify-filter-apply')));
    await waitFor(() =>
      expect(lastQuery().filters).toEqual([
        { field: 'status', op: 'in', values: ['INVALID', 'RISKY'] },
        { field: 'source', op: 'in', values: ['BULK'] },
      ]),
    );
    const before = callsTo(CrmAppEmailVerificationsDocument).length;
    await act(async () => screen.getByTestId('email-history').props.onRefresh());
    expect(callsTo(CrmAppEmailVerificationsDocument)).toHaveLength(before + 1);
  });
});

describe('EmailVerifierScreen — a file of addresses', () => {
  it('sends the picked file, says how many are being checked, and shows it running', async () => {
    jobs = [{ id: 'j1', kind: 'EMAIL_VERIFY', table: '', status: 'RUNNING' }];
    picked();
    renderWithTheme(<EmailVerifierScreen />);
    await upload();
    expect(readFileBase64).toHaveBeenCalledWith('file:///leads.csv');
    expect(callsTo(CrmAppVerifyEmailsBulkDocument)[0]?.[1]).toEqual({
      content_base64: 'ZW1haWw=',
      filename: 'leads.csv',
    });
    expect(screen.getByTestId('email-bulk-started')).toHaveTextContent(/Checking 2 emails/);
    expect(screen.getByTestId('email-bulk-running')).toHaveTextContent(/1 bulk check is running/);
    // It ends: the history is read once more and the running line goes.
    const before = callsTo(CrmAppEmailVerificationsDocument).length;
    jobs = [];
    await act(async () => useJobsStore.getState().load());
    expect(screen.queryByTestId('email-bulk-running')).toBeNull();
    await waitFor(() =>
      expect(callsTo(CrmAppEmailVerificationsDocument).length).toBeGreaterThan(before),
    );
  });

  it('does nothing when no file is picked, and says why a file was refused', async () => {
    pick.mockResolvedValue({ canceled: true, assets: null });
    renderWithTheme(<EmailVerifierScreen />);
    await upload();
    expect(callsTo(CrmAppVerifyEmailsBulkDocument)).toHaveLength(0);
    picked();
    bulk = () => {
      throw new Error('This file has no column named "email"');
    };
    await upload();
    expect(screen.getByTestId('email-bulk-error')).toHaveTextContent(/no column named "email"/);
    expect(screen.queryByTestId('email-bulk-started')).toBeNull();
    (readFileBase64 as jest.Mock).mockRejectedValue(new Error(''));
    await upload();
    expect(screen.getByTestId('email-bulk-error')).toHaveTextContent(
      /This file could not be checked/,
    );
  });
});
