import { act, renderHook, waitFor } from '@testing-library/react-native';

import { ClubWhatsappTrigger, TableSortDir, WhatsappProvider } from '@/generated/graphql/graphql';
import {
  ClubWhatsappCommunicationsDocument,
  ClubWhatsappGroupChoicesDocument,
  ClubWhatsappPreviewDocument,
  ClubWhatsappSettingsDocument,
  ClubWhatsappStatusDocument,
  RetryClubWhatsappEventDocument,
  SaveClubWhatsappSettingsDocument,
  SendClubWhatsappTestDocument,
} from '@/graphql/club-whatsapp';
import { useClubWhatsappLog } from '@/hooks/useClubWhatsappLog';
import { useClubWhatsappPreview } from '@/hooks/useClubWhatsappPreview';
import { useClubWhatsappSettings } from '@/hooks/useClubWhatsappSettings';
import { useClubWhatsappStatus } from '@/hooks/useClubWhatsappStatus';
import { graphqlRequest } from '@/services/graphql.client';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const mockRequest = graphqlRequest as jest.Mock;

const settings = (over: Record<string, unknown> = {}) => ({
  club_id: 'c1',
  enabled: true,
  paused: false,
  group_provider: WhatsappProvider.Openwa,
  individual_provider: WhatsappProvider.Aisensy,
  destinations: [],
  triggers: [{ trigger: ClubWhatsappTrigger.MemberJoined, enabled: true }],
  announcement_template: 'A',
  welcome_template: 'W',
  follower_update_mode: 'OFF',
  follower_update_every: 5,
  last_follower_message_at: null,
  updated_at: null,
  ...over,
});
const choice = {
  account_key: 'k',
  account_phone: '9198',
  group_jid: '1@g.us',
  name: 'G',
  community_name: '',
  can_post: true,
};
const input = {
  enabled: true,
  paused: false,
  group_provider: 'OPENWA' as const,
  destinations: [],
  triggers: [{ trigger: 'MEMBER_JOINED' as const, enabled: false }],
  announcement_template: 'A',
  welcome_template: 'W',
  follower_update_mode: 'OFF' as const,
  follower_update_every: 5,
};

type Handler = (variables: unknown) => Promise<unknown>;
function serve(handlers: Map<unknown, Handler>) {
  mockRequest.mockImplementation((doc: unknown, variables: unknown) => {
    const handler = handlers.get(doc);
    return handler ? handler(variables) : Promise.reject(new Error('unexpected document'));
  });
}

beforeEach(() => mockRequest.mockReset());

describe('useClubWhatsappSettings', () => {
  const reads = (settingsRow = settings()) =>
    new Map<unknown, Handler>([
      [ClubWhatsappSettingsDocument, async () => ({ clubWhatsappSettings: settingsRow })],
      [ClubWhatsappGroupChoicesDocument, async () => ({ clubWhatsappGroupChoices: [choice] })],
    ]);

  it('reads the settings and the group choices for the club', async () => {
    serve(reads());
    const { result } = renderHook(() => useClubWhatsappSettings('c1', 'generic'));
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.settings).not.toBeNull());
    expect(result.current.isLoading).toBe(false);
    expect(result.current.choices).toEqual([choice]);
    expect(result.current.error).toBeNull();
    expect(mockRequest).toHaveBeenCalledWith(
      ClubWhatsappSettingsDocument,
      { clubId: 'c1' },
      { auth: true },
    );
    expect(mockRequest).toHaveBeenCalledWith(
      ClubWhatsappGroupChoicesDocument,
      { clubId: 'c1' },
      { auth: true },
    );
  });

  it('says why a read failed and reads again on retry', async () => {
    mockRequest.mockRejectedValue(new Error('No access to this club'));
    const { result } = renderHook(() => useClubWhatsappSettings('c1', 'generic'));
    await waitFor(() => expect(result.current.error).toBe('No access to this club'));
    expect(result.current.isLoading).toBe(false);

    serve(reads());
    await act(async () => {
      await result.current.refetch();
    });
    expect(result.current.settings?.club_id).toBe('c1');
    expect(result.current.error).toBeNull();
  });

  it('saves with the generated enums, keeps what the server answered and moves the version on', async () => {
    const handlers = reads();
    handlers.set(SaveClubWhatsappSettingsDocument, async () => ({
      saveClubWhatsappSettings: settings({ updated_at: '2031-02-02T00:00:00.000Z' }),
    }));
    serve(handlers);
    const { result } = renderHook(() => useClubWhatsappSettings('c1', 'generic'));
    await waitFor(() => expect(result.current.settings).not.toBeNull());

    await act(async () => {
      await result.current.save(input);
    });
    expect(mockRequest).toHaveBeenCalledWith(
      SaveClubWhatsappSettingsDocument,
      {
        clubId: 'c1',
        input: {
          ...input,
          group_provider: WhatsappProvider.Openwa,
          triggers: [{ trigger: ClubWhatsappTrigger.MemberJoined, enabled: false }],
        },
      },
      { auth: true },
    );
    expect(result.current.saved).toBe(true);
    expect(result.current.version).toBe(1);
    expect(result.current.busy).toBe(false);
    expect(result.current.settings?.updated_at).toBe('2031-02-02T00:00:00.000Z');
  });

  it('rejects a refused save so the form can say why, and is not marked saved', async () => {
    const handlers = reads();
    handlers.set(SaveClubWhatsappSettingsDocument, async () => {
      throw new Error('Pick another group');
    });
    serve(handlers);
    const { result } = renderHook(() => useClubWhatsappSettings('c1', 'generic'));
    await waitFor(() => expect(result.current.settings).not.toBeNull());

    await act(async () => {
      await expect(result.current.save(input)).rejects.toThrow('Pick another group');
    });
    expect(result.current.saved).toBe(false);
    expect(result.current.version).toBe(0);
    expect(result.current.busy).toBe(false);
  });
});

describe('useClubWhatsappPreview', () => {
  const preview = {
    announcement: 'Sunday run',
    banner_url: 'https://img/b.jpg',
    welcome: 'Welcome!',
  };

  it('reads the preview', async () => {
    serve(new Map([[ClubWhatsappPreviewDocument, async () => ({ clubWhatsappPreview: preview })]]));
    const { result } = renderHook(() => useClubWhatsappPreview('c1', 'generic'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.preview).toEqual(preview);
    expect(result.current.error).toBeNull();
  });

  it('says why the preview could not be read, with the fallback for an empty error', async () => {
    mockRequest.mockRejectedValue(new Error(''));
    const { result } = renderHook(() => useClubWhatsappPreview('c1', 'generic'));
    await waitFor(() => expect(result.current.error).toBe('generic'));
    expect(result.current.preview).toBeNull();
  });

  it.each([
    ['a posted test', { id: 't1', status: 'SENT', error: '' }, { ok: true, reason: '' }],
    [
      'a refused test with its reason',
      { id: 't1', status: 'FAILED', error: 'Not an admin' },
      { ok: false, reason: 'Not an admin' },
    ],
    ['no answer at all', null, { ok: false, reason: '' }],
  ])('reports %s', async (_what, answer, expected) => {
    serve(
      new Map<unknown, Handler>([
        [ClubWhatsappPreviewDocument, async () => ({ clubWhatsappPreview: preview })],
        [SendClubWhatsappTestDocument, async () => ({ sendClubWhatsappTest: answer })],
      ]),
    );
    const { result } = renderHook(() => useClubWhatsappPreview('c1', 'generic'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () => {
      await result.current.sendTest();
    });
    expect(result.current.result).toEqual(expected);
    expect(result.current.sending).toBe(false);
    expect(mockRequest).toHaveBeenCalledWith(
      SendClubWhatsappTestDocument,
      { clubId: 'c1' },
      { auth: true },
    );
  });

  it('reports a test the server threw on', async () => {
    serve(
      new Map<unknown, Handler>([
        [ClubWhatsappPreviewDocument, async () => ({ clubWhatsappPreview: preview })],
        [
          SendClubWhatsappTestDocument,
          async () => {
            throw new Error('Gateway down');
          },
        ],
      ]),
    );
    const { result } = renderHook(() => useClubWhatsappPreview('c1', 'generic'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () => {
      await result.current.sendTest();
    });
    expect(result.current.result).toEqual({ ok: false, reason: 'Gateway down' });
  });
});

describe('useClubWhatsappStatus', () => {
  const status = { global_paused: false, pending: 2, suppressed: 1, failed: [], destinations: [] };

  it('reads the status, retries a failed event and reads it again', async () => {
    const after = { ...status, pending: 3 };
    let reads = 0;
    serve(
      new Map<unknown, Handler>([
        [
          ClubWhatsappStatusDocument,
          async () => ({ clubWhatsappAutomationStatus: reads++ === 0 ? status : after }),
        ],
        [RetryClubWhatsappEventDocument, async () => ({ retryClubWhatsappEvent: true })],
      ]),
    );
    const { result } = renderHook(() => useClubWhatsappStatus('c1', 'generic'));
    await waitFor(() => expect(result.current.status).toEqual(status));

    await act(async () => {
      await result.current.retry('e1');
    });
    expect(mockRequest).toHaveBeenCalledWith(
      RetryClubWhatsappEventDocument,
      { clubId: 'c1', eventId: 'e1' },
      { auth: true },
    );
    expect(result.current.status).toEqual(after);
    expect(result.current.retrying).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('says why a read or a retry failed', async () => {
    mockRequest.mockRejectedValue(new Error('Offline'));
    const { result } = renderHook(() => useClubWhatsappStatus('c1', 'generic'));
    await waitFor(() => expect(result.current.error).toBe('Offline'));

    mockRequest.mockRejectedValue(new Error('Event already sent'));
    await act(async () => {
      await result.current.retry('e1');
    });
    expect(result.current.error).toBe('Event already sent');
    expect(result.current.retrying).toBe(false);
  });
});

describe('useClubWhatsappLog', () => {
  it('pages the club log newest first', async () => {
    const rows = [{ id: 'm1' }];
    mockRequest.mockResolvedValue({ clubWhatsappCommunications: { rows, total: 1 } });
    const { result } = renderHook(() => useClubWhatsappLog('c1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.rows).toEqual(rows);
    expect(result.current.hasMore).toBe(false);
    expect(mockRequest).toHaveBeenCalledWith(
      ClubWhatsappCommunicationsDocument,
      {
        clubId: 'c1',
        query: { page: 1, page_size: 20, sort_by: 'created_at', sort_dir: TableSortDir.Desc },
      },
      { auth: true },
    );
  });
});
