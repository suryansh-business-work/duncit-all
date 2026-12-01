import { act, renderHook } from '@testing-library/react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

import { tutorialItem } from '@/utils/__mocks__/tutorial-fixture';
import { useTutorialMenu } from '@/hooks/useTutorialMenu';
import { useTutorialOptions } from '@/hooks/useTutorialOptions';
import { graphqlRequest } from '@/services/graphql.client';
import { DEFAULT_TUTORIAL_OPTIONS } from '@duncit/utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///cache/',
  downloadAsync: jest.fn(),
}));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));

const request = graphqlRequest as jest.Mock;
const download = FileSystem.downloadAsync as jest.Mock;
const available = Sharing.isAvailableAsync as jest.Mock;
const shareFile = Sharing.shareAsync as jest.Mock;
const patch = jest.fn();
const notice = jest.fn();
const item = tutorialItem();

beforeEach(() => {
  jest.clearAllMocks();
  download.mockResolvedValue({ status: 200, uri: 'file:///cache/Join-a-pod.mp4' });
  available.mockResolvedValue(true);
});

const setup = () => renderHook(() => useTutorialMenu(patch, notice)).result;
const failed = () =>
  expect(notice).toHaveBeenLastCalledWith({ text: expect.any(String), failed: true });
const said = (text: string) => expect(notice).toHaveBeenLastCalledWith({ text, failed: false });

describe('opening and closing', () => {
  it('opens on one video and closes when an entry is picked', async () => {
    const result = setup();
    act(() => result.current.openMenu(item));
    expect(result.current.menuFor).toBe(item);
    await act(() => result.current.run('insights', item));
    expect(result.current.menuFor).toBeNull();
    expect(result.current.insightsFor).toBe(item);
    act(() => result.current.closeInsights());
    expect(result.current.insightsFor).toBeNull();
    act(() => result.current.openMenu(item));
    act(() => result.current.closeMenu());
    expect(result.current.menuFor).toBeNull();
  });

  it('opens the report form for this video', async () => {
    const result = setup();
    await act(() => result.current.run('report', item));
    expect(result.current.reportFor).toBe('t1');
    act(() => result.current.closeReport());
    expect(result.current.reportFor).toBeNull();
  });
});

describe('save', () => {
  it("shows at once, keeps the server's count and says which way it went", async () => {
    const result = setup();
    request.mockResolvedValueOnce({ toggleTutorialSave: { saved: true, save_count: 8 } });
    await act(() => result.current.run('save', item));
    expect(patch.mock.calls).toEqual([
      ['t1', { saved_by_me: true, save_count: 7 }],
      ['t1', { saved_by_me: true, save_count: 8 }],
    ]);
    said('Saved to your learnings');
    request.mockResolvedValueOnce({ toggleTutorialSave: { saved: false, save_count: 7 } });
    await act(() => result.current.run('save', tutorialItem({ saved_by_me: true })));
    said('Removed from saved');
  });

  it('goes back when it fails', async () => {
    request.mockRejectedValue(new Error('down'));
    const result = setup();
    await act(() => result.current.run('save', item));
    expect(patch).toHaveBeenLastCalledWith('t1', { saved_by_me: false, save_count: 6 });
    failed();
  });
});

describe('was this helpful?', () => {
  it('sends the answer and thanks for it', async () => {
    request.mockResolvedValue({
      rateTutorial: { helpful: true, helpful_count: 8, not_helpful_count: 1 },
    });
    const result = setup();
    await act(() => result.current.run('helpful', item));
    expect(request.mock.calls[0][1]).toEqual({ tutorial_id: 't1', helpful: true });
    said('Thanks for your feedback');
  });

  it('takes the answer back on the same tap, without a thank-you', async () => {
    request.mockResolvedValue({
      rateTutorial: { helpful: null, helpful_count: 7, not_helpful_count: 0 },
    });
    const result = setup();
    await act(() => result.current.run('notHelpful', tutorialItem({ helpful_by_me: false })));
    expect(request.mock.calls[0][1]).toEqual({ tutorial_id: 't1', helpful: null });
    expect(patch).toHaveBeenLastCalledWith('t1', {
      helpful_by_me: null,
      helpful_count: 7,
      not_helpful_count: 0,
    });
    expect(notice).not.toHaveBeenCalled();
  });

  it('goes back when it fails', async () => {
    request.mockRejectedValue(new Error('down'));
    const result = setup();
    await act(() => result.current.run('notHelpful', item));
    expect(patch).toHaveBeenLastCalledWith('t1', {
      helpful_by_me: null,
      helpful_count: 7,
      not_helpful_count: 1,
    });
    failed();
  });
});

describe('mark as watched', () => {
  it('is sent as a manual mark', async () => {
    request.mockResolvedValue({ markTutorialWatched: { view_count: 31 } });
    const result = setup();
    await act(() => result.current.run('watched', item));
    expect(request.mock.calls[0][1]).toEqual({ tutorial_id: 't1', manual: true });
    expect(patch).toHaveBeenLastCalledWith('t1', { view_count: 31 });
    said('Marked as watched');
  });

  it('goes back when it fails', async () => {
    request.mockRejectedValue(new Error('down'));
    const result = setup();
    await act(() => result.current.run('watched', item));
    expect(patch).toHaveBeenLastCalledWith('t1', { watched_by_me: false });
    failed();
  });
});

describe('download', () => {
  const link = { downloadTutorial: { url: 'https://x.test/a.mp4', file_name: 'Join-a-pod.mp4' } };

  it('fetches the file and opens the system sheet to keep it', async () => {
    request.mockResolvedValue(link);
    const result = setup();
    await act(() => result.current.run('download', item));
    expect(download).toHaveBeenCalledWith('https://x.test/a.mp4', 'file:///cache/Join-a-pod.mp4');
    expect(shareFile).toHaveBeenCalledWith('file:///cache/Join-a-pod.mp4', {
      mimeType: 'video/mp4',
    });
  });

  it.each([
    ['the server refuses the link', () => request.mockRejectedValue(new Error('FORBIDDEN'))],
    [
      'the file is refused',
      () => {
        request.mockResolvedValue(link);
        download.mockResolvedValue({ status: 403, uri: 'x' });
      },
    ],
    [
      'the phone cannot share files',
      () => {
        request.mockResolvedValue(link);
        available.mockResolvedValue(false);
      },
    ],
  ])('says so when %s', async (_name, arrange) => {
    arrange();
    const result = setup();
    await act(() => result.current.run('download', item));
    expect(shareFile).not.toHaveBeenCalled();
    failed();
  });
});

describe('useTutorialOptions', () => {
  it('starts with the defaults and follows Support', async () => {
    request.mockResolvedValue({
      tutorialOptions: { ...DEFAULT_TUTORIAL_OPTIONS, allow_download: true },
    });
    const { result } = renderHook(() => useTutorialOptions());
    expect(result.current).toEqual(DEFAULT_TUTORIAL_OPTIONS);
    await act(async () => undefined);
    expect(result.current.allow_download).toBe(true);
  });

  it('keeps the defaults when it cannot be read, or the screen has gone', async () => {
    request.mockRejectedValue(new Error('down'));
    const { result } = renderHook(() => useTutorialOptions());
    await act(async () => undefined);
    expect(result.current).toEqual(DEFAULT_TUTORIAL_OPTIONS);

    let answer: (value: unknown) => void = () => undefined;
    request.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const gone = renderHook(() => useTutorialOptions());
    gone.unmount();
    await act(async () =>
      answer({ tutorialOptions: { ...DEFAULT_TUTORIAL_OPTIONS, allow_download: true } }),
    );
    expect(gone.result.current.allow_download).toBe(false);
  });
});
