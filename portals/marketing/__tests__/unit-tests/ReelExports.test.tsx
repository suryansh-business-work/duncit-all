import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react';
import { notify, notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { uploadFileWithTicket } from '@duncit/media-picker';
import { copyToClipboard } from '@duncit/utils';
import { logs } from '@duncit/logs';
import {
  CANCEL_REEL_EXPORT,
  COMPLETE_REEL_EXPORT,
  DELETE_REEL_EXPORT,
  FAIL_REEL_EXPORT,
  PREPARE_REEL_EXPORT_UPLOAD,
  REEL_EXPORTS,
  REQUEST_REEL_EXPORT,
  START_REEL_EXPORT,
  type ReelExportRecord,
} from '../../src/pages/reels/export.queries';
import ExportStoredLink from '../../src/pages/reels/studio/export/ExportStoredLink';
import { useReelExport } from '../../src/pages/reels/studio/export/useReelExport';
import ExportsDialog from '../../src/pages/reels/studio/exports/ExportsDialog';
import StudioDialogs from '../../src/pages/reels/studio/tools/StudioDialogs';
import StudioToolbar from '../../src/pages/reels/studio/StudioToolbar';
import type { StudioTools } from '../../src/pages/reels/studio/tools/useStudioTools';
import type { ReelActions } from '../../src/pages/reels/studio/useReelActions';
import type { ReelProject } from '../../src/pages/reels/types';
import { renderWithProviders } from '../testkit';
import { answerQuery, mutationOf, polling, reelProject, reelScene, reelSpec, resetApollo } from '../mocks/reel-apollo-mock';

const renderer = vi.hoisted(() => ({ canRenderMediaOnWeb: vi.fn(), renderMediaOnWeb: vi.fn() }));
const confirmMock = vi.hoisted(() => vi.fn());

vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('../mocks/reel-apollo-mock')).hooks,
}));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notify: vi.fn(),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
  useConfirm: () => confirmMock,
}));
vi.mock('@duncit/media-picker', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/media-picker')>()),
  uploadFileWithTicket: vi.fn(),
}));
vi.mock('@duncit/utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/utils')>()),
  copyToClipboard: vi.fn(),
}));
vi.mock('@duncit/logs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@duncit/logs')>();
  return { ...actual, logs: { ...actual.logs, portal: { ...actual.logs.portal, marketing: { error: vi.fn() } } } };
});
vi.mock('@remotion/web-renderer', () => renderer);
vi.mock('../../src/pages/reels/composition/ReelComposition', () => ({ ReelComposition: () => null }));

const LINK = 'https://server.duncit.com/app-builds/reel-exports/9f-jam.mp4';

const record = (over: Partial<ReelExportRecord> = {}): ReelExportRecord => ({
  id: 'e1',
  project_id: 'DUN-REEL-1',
  engine: 'BROWSER',
  status: 'READY',
  file_name: 'jam-night-recap.mp4',
  container: 'mp4',
  width: 1080,
  height: 1920,
  duration_ms: 2000,
  size_bytes: 2048,
  progress: 1,
  error: null,
  requested_by: 'reels@duncit.com',
  run_url: null,
  download_url: LINK,
  created_at: '2026-11-29T10:00:00.000Z',
  ...over,
});

const project = (over: Partial<ReelProject> = {}) => reelProject({ assets: [], spec: reelSpec({ scenes: [reelScene({ asset_id: '' })] }), ...over });

beforeEach(() => {
  resetApollo();
  for (const mock of [notify, notifyError, notifySuccess, uploadFileWithTicket, copyToClipboard, confirmMock, logs.portal.marketing.error]) vi.mocked(mock).mockReset();
  renderer.canRenderMediaOnWeb.mockReset().mockResolvedValue({ canRender: true, issues: [] });
  renderer.renderMediaOnWeb.mockReset().mockResolvedValue({ getBlob: async () => new Blob(['mp4-bytes']) });
});

describe('useReelExport — the record every export leaves', () => {
  const recorded = () => {
    mutationOf(START_REEL_EXPORT).mockResolvedValue({ data: { startReelExport: { id: 'e1' } } });
    mutationOf(PREPARE_REEL_EXPORT_UPLOAD).mockResolvedValue({ data: { prepareReelExportUpload: { upload_url: 'https://server.duncit.com/upload', ticket: 't1' } } });
    mutationOf(COMPLETE_REEL_EXPORT).mockResolvedValue({ data: { completeReelExport: record() } });
    vi.mocked(uploadFileWithTicket).mockImplementation(async (_file, _pass, onProgress) => {
      onProgress?.(50);
      return {};
    });
  };

  it('starts the record with the first frame, keeps the file on the server, and holds its download link', async () => {
    recorded();
    const { result } = renderHook(() => useReelExport(project()));
    await act(() => result.current.start());
    expect(mutationOf(START_REEL_EXPORT)).toHaveBeenCalledWith({
      variables: {
        input: {
          project_id: 'DUN-REEL-1',
          file_name: 'jam-night-recap.mp4',
          container: 'mp4',
          video_codec: 'h264',
          width: 1080,
          height: 1920,
          fps: 30,
          duration_ms: 2000,
          scale: 1,
          muted: false,
        },
      },
    });
    expect(mutationOf(PREPARE_REEL_EXPORT_UPLOAD)).toHaveBeenCalledWith({ variables: { id: 'e1', size_bytes: 9 } });
    expect(uploadFileWithTicket).toHaveBeenCalledWith(expect.any(File), { uploadUrl: 'https://server.duncit.com/upload', ticket: 't1' }, expect.any(Function));
    expect(mutationOf(COMPLETE_REEL_EXPORT)).toHaveBeenCalledWith({ variables: { id: 'e1' } });
    expect(result.current.state).toMatchObject({ phase: 'rendered', stored: { download_url: LINK }, storeError: null });
  });

  it('records the size and length the export options chose', async () => {
    recorded();
    const chosen = {
      container: 'webm' as const,
      videoCodec: null,
      audioCodec: null,
      videoBitrate: 'medium' as const,
      audioBitrate: 'low' as const,
      muted: true,
      scale: 0.5,
      hardwareAcceleration: 'no-preference' as const,
      keyframeIntervalInSeconds: 2,
      frameRange: [0, 29] as [number, number],
      mimeType: 'video/webm',
    };
    const { result } = renderHook(() => useReelExport(project()));
    await act(() => result.current.start(chosen));
    expect(mutationOf(START_REEL_EXPORT)).toHaveBeenCalledWith({
      variables: { input: expect.objectContaining({ container: 'webm', video_codec: '', width: 540, height: 960, duration_ms: 1000, scale: 0.5, muted: true }) },
    });
  });

  it('keeps the file to save, with the reason, when the server will not keep it — and closes the record as failed', async () => {
    recorded();
    mutationOf(PREPARE_REEL_EXPORT_UPLOAD).mockRejectedValue(new Error('The server is low on storage.'));
    const { result } = renderHook(() => useReelExport(project()));
    await act(() => result.current.start());
    expect(result.current.state).toMatchObject({ phase: 'rendered', stored: null, storeError: 'The server is low on storage.' });
    expect(mutationOf(FAIL_REEL_EXPORT)).toHaveBeenCalledWith({ variables: { id: 'e1', error: 'The server is low on storage.' } });
    expect(uploadFileWithTicket).not.toHaveBeenCalled();
  });

  it('still renders when the record could not be started, and says the file was not kept', async () => {
    mutationOf(START_REEL_EXPORT).mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useReelExport(project()));
    await act(() => result.current.start());
    expect(renderer.renderMediaOnWeb).toHaveBeenCalled();
    expect(mutationOf(PREPARE_REEL_EXPORT_UPLOAD)).not.toHaveBeenCalled();
    expect(result.current.state).toMatchObject({ phase: 'rendered', stored: null, storeError: expect.stringContaining('could not be reached') });
  });

  it('treats an upload the server never answered as not kept', async () => {
    recorded();
    mutationOf(PREPARE_REEL_EXPORT_UPLOAD).mockResolvedValue({ data: null });
    const { result } = renderHook(() => useReelExport(project()));
    await act(() => result.current.start());
    expect(result.current.state).toMatchObject({ phase: 'rendered', storeError: expect.stringContaining('did not take the file') });
  });

  it('renders without a record when the server answers the start with nothing', async () => {
    mutationOf(START_REEL_EXPORT).mockResolvedValue({ data: null });
    const { result } = renderHook(() => useReelExport(project()));
    await act(() => result.current.start());
    expect(mutationOf(PREPARE_REEL_EXPORT_UPLOAD)).not.toHaveBeenCalled();
    expect(result.current.state).toMatchObject({ phase: 'rendered', stored: null });
  });

  it('treats a file the server never confirmed as not kept', async () => {
    recorded();
    mutationOf(COMPLETE_REEL_EXPORT).mockResolvedValue({ data: null });
    const { result } = renderHook(() => useReelExport(project()));
    await act(() => result.current.start());
    expect(result.current.state).toMatchObject({ phase: 'rendered', stored: null, storeError: expect.stringContaining('did not take the file') });
  });

  it('logs a failure or cancel report the server did not take, without bothering the operator', async () => {
    recorded();
    mutationOf(FAIL_REEL_EXPORT).mockRejectedValue(new Error('offline'));
    renderer.renderMediaOnWeb.mockRejectedValue(new Error('encoder stalled'));
    const { result } = renderHook(() => useReelExport(project()));
    await act(() => result.current.start());
    await waitFor(() => expect(logs.portal.marketing.error).toHaveBeenCalledWith('reels', 'exportRecordFail', { error: expect.any(Error) }));
    expect(result.current.state).toEqual({ phase: 'failed', message: 'encoder stalled' });

    mutationOf(CANCEL_REEL_EXPORT).mockRejectedValue(new Error('offline'));
    renderer.renderMediaOnWeb.mockImplementation(
      ({ signal }: { signal: AbortSignal }) => new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('aborted'))))
    );
    let done: Promise<void> = Promise.resolve();
    act(() => {
      done = result.current.start();
    });
    await waitFor(() => expect(renderer.renderMediaOnWeb).toHaveBeenCalledTimes(2));
    await act(async () => {
      result.current.cancel();
      await done;
    });
    await waitFor(() => expect(logs.portal.marketing.error).toHaveBeenCalledWith('reels', 'exportRecordCancel', { error: expect.any(Error) }));
  });

  it('keeps why a render failed on its record', async () => {
    recorded();
    renderer.renderMediaOnWeb.mockRejectedValue(new Error('encoder stalled'));
    const { result } = renderHook(() => useReelExport(project()));
    await act(() => result.current.start());
    expect(mutationOf(FAIL_REEL_EXPORT)).toHaveBeenCalledWith({ variables: { id: 'e1', error: 'encoder stalled' } });
  });

  it('marks the record cancelled when the operator cancels the render', async () => {
    recorded();
    renderer.renderMediaOnWeb.mockImplementation(
      ({ signal }: { signal: AbortSignal }) => new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('aborted'))))
    );
    const { result } = renderHook(() => useReelExport(project()));
    let done: Promise<void> = Promise.resolve();
    act(() => {
      done = result.current.start();
    });
    await waitFor(() => expect(renderer.renderMediaOnWeb).toHaveBeenCalled());
    await act(async () => {
      result.current.cancel();
      await done;
    });
    expect(mutationOf(CANCEL_REEL_EXPORT)).toHaveBeenCalledWith({ variables: { id: 'e1' } });
    expect(result.current.state).toEqual({ phase: 'idle' });
  });
});

describe('ExportStoredLink', () => {
  it('shows the download link and copies it, saying whether the copy landed', async () => {
    vi.mocked(copyToClipboard).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    renderWithProviders(<ExportStoredLink downloadUrl={LINK} storeError={null} />);
    expect(screen.getByTestId('reel-export-link')).toHaveValue(LINK);
    fireEvent.click(screen.getByTestId('reel-export-copy-link'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Download link copied'));
    fireEvent.click(screen.getByTestId('reel-export-copy-link'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledTimes(1));
    expect(copyToClipboard).toHaveBeenCalledWith(LINK);
  });

  it('says why the file was not kept, and shows nothing while there is no link', () => {
    const { unmount } = renderWithProviders(<ExportStoredLink downloadUrl={null} storeError="disk full" />);
    expect(screen.getByTestId('reel-export-store-error')).toHaveTextContent('The file was not kept on the server (disk full).');
    unmount();
    renderWithProviders(<ExportStoredLink downloadUrl={null} storeError={null} />);
    expect(screen.queryByTestId('reel-export-stored')).not.toBeInTheDocument();
  });
});

describe('ExportsDialog', () => {
  const open = (over: Partial<ReelProject> = {}) => renderWithProviders(<ExportsDialog open onClose={vi.fn()} project={project(over)} />);

  it('says there are no exports yet, and keeps no list reading itself', () => {
    answerQuery(REEL_EXPORTS, { data: { reelExports: [] } });
    open();
    expect(screen.getByTestId('reel-exports-empty')).toHaveTextContent('No exports yet');
    expect(polling.start).not.toHaveBeenCalled();
  });

  it('lists each export with what can be done with it', () => {
    answerQuery(REEL_EXPORTS, {
      data: {
        reelExports: [
          record(),
          record({ id: 'e2', status: 'FAILED', error: 'encoder stalled', download_url: null }),
          record({ id: 'e3', engine: 'CLOUD', status: 'RENDERING', progress: 0.4, download_url: null, run_url: 'https://github.com/duncit/duncit-all/actions/runs/7' }),
        ],
      },
    });
    open();
    const ready = within(screen.getByTestId('reel-export-row-e1'));
    expect(ready.getByText('Ready')).toBeInTheDocument();
    expect(ready.getByText('This browser')).toBeInTheDocument();
    expect(ready.getByRole('link', { name: /download/i })).toHaveAttribute('href', LINK);
    expect(ready.getByText(/ · reels@duncit\.com · 0:02 · 1080×1920 · 2 KB$/)).toBeInTheDocument();
    expect(within(screen.getByTestId('reel-export-row-e2')).getByTestId('reel-export-error-e2')).toHaveTextContent('encoder stalled');
    const cloud = within(screen.getByTestId('reel-export-row-e3'));
    expect(cloud.getByText('Cloud')).toBeInTheDocument();
    expect(cloud.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40');
    expect(cloud.getByRole('link', { name: /open run/i })).toHaveAttribute('href', 'https://github.com/duncit/duncit-all/actions/runs/7');
    expect(cloud.queryByTestId('reel-export-delete-e3')).not.toBeInTheDocument();
    // While one is still going the list keeps reading itself.
    expect(polling.start).toHaveBeenCalledWith(5000);
  });

  it('shows only the facts an export has, and no stale error on a finished one', () => {
    answerQuery(REEL_EXPORTS, {
      data: {
        reelExports: [
          record({ id: 'e4', status: 'CANCELLED', created_at: null, duration_ms: 0, width: 0, download_url: null, error: 'Cancelled.' }),
          record({ id: 'e5', error: 'an earlier attempt failed' }),
        ],
      },
    });
    open();
    expect(within(screen.getByTestId('reel-export-row-e4')).getByText('reels@duncit.com')).toBeInTheDocument();
    expect(screen.getByTestId('reel-export-error-e4')).toHaveTextContent('Cancelled.');
    expect(screen.queryByTestId('reel-export-error-e5')).not.toBeInTheDocument();
    expect(polling.start).not.toHaveBeenCalled();
  });

  it('keeps showing the list while it is read again', () => {
    answerQuery(REEL_EXPORTS, { data: { reelExports: [record()] }, loading: true });
    open();
    expect(screen.getByTestId('reel-export-row-e1')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar', { name: 'Loading exports' })).not.toBeInTheDocument();
  });

  it('stops reading itself once closed', () => {
    answerQuery(REEL_EXPORTS, { data: { reelExports: [record({ status: 'RENDERING', engine: 'CLOUD', progress: 0, download_url: null })] } });
    const { unmount } = open();
    expect(screen.getByTestId('reel-export-row-e1').querySelector('[role="progressbar"]')).not.toHaveAttribute('aria-valuenow');
    unmount();
    expect(polling.stop).toHaveBeenCalled();
  });

  it('copies a finished export’s link', async () => {
    vi.mocked(copyToClipboard).mockResolvedValue(true);
    answerQuery(REEL_EXPORTS, { data: { reelExports: [record()] } });
    open();
    fireEvent.click(within(screen.getByTestId('reel-export-row-e1')).getByRole('button', { name: /copy link/i }));
    await waitFor(() => expect(copyToClipboard).toHaveBeenCalledWith(LINK));
  });

  it('starts a cloud render of the reel and says so', async () => {
    answerQuery(REEL_EXPORTS, { data: { reelExports: [] } });
    mutationOf(REQUEST_REEL_EXPORT).mockResolvedValue({ data: {} });
    open();
    fireEvent.click(screen.getByTestId('reel-exports-cloud'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Cloud render started. It shows here when it is ready.'));
    expect(mutationOf(REQUEST_REEL_EXPORT)).toHaveBeenCalledWith({ variables: { project_id: 'DUN-REEL-1' } });
  });

  it('shows the server’s refusal of a cloud render', async () => {
    answerQuery(REEL_EXPORTS, { data: { reelExports: [] } });
    mutationOf(REQUEST_REEL_EXPORT).mockRejectedValue(new Error('A cloud render of this reel is already running.'));
    open();
    fireEvent.click(screen.getByTestId('reel-exports-cloud'));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('A cloud render of this reel is already running.', 'error'));
  });

  it('offers no cloud render for a reel with no scenes', () => {
    answerQuery(REEL_EXPORTS, { data: { reelExports: [] } });
    open({ spec: reelSpec({ scenes: [] }) });
    expect(screen.getByTestId('reel-exports-cloud')).toBeDisabled();
  });

  it('cancels an export still going', async () => {
    answerQuery(REEL_EXPORTS, { data: { reelExports: [record({ status: 'QUEUED', engine: 'CLOUD', download_url: null, progress: 0 })] } });
    open();
    fireEvent.click(screen.getByTestId('reel-export-cancel-e1'));
    await waitFor(() => expect(mutationOf(CANCEL_REEL_EXPORT)).toHaveBeenCalledWith({ variables: { id: 'e1' } }));
    expect(notifySuccess).toHaveBeenCalledWith('Export cancelled');
  });

  it('deletes an export only once the operator agrees', async () => {
    answerQuery(REEL_EXPORTS, { data: { reelExports: [record()] } });
    confirmMock.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    open();
    fireEvent.click(screen.getByTestId('reel-export-delete-e1'));
    await waitFor(() => expect(confirmMock).toHaveBeenCalledTimes(1));
    expect(mutationOf(DELETE_REEL_EXPORT)).not.toHaveBeenCalled();
    expect(confirmMock).toHaveBeenCalledWith(expect.objectContaining({ destructive: true, message: expect.stringContaining('jam-night-recap.mp4') }));
    fireEvent.click(screen.getByTestId('reel-export-delete-e1'));
    await waitFor(() => expect(mutationOf(DELETE_REEL_EXPORT)).toHaveBeenCalledWith({ variables: { id: 'e1' } }));
    expect(notifySuccess).toHaveBeenCalledWith('Export deleted');
  });

  it('shows the list loading and a list that could not be read', () => {
    answerQuery(REEL_EXPORTS, { loading: true });
    const { unmount } = open();
    expect(screen.getByRole('progressbar', { name: 'Loading exports' })).toBeInTheDocument();
    unmount();
    answerQuery(REEL_EXPORTS, { error: new Error('The server refused.') });
    open();
    expect(screen.getByRole('alert')).toHaveTextContent('The server refused.');
  });

  it('has its own button on the studio toolbar', () => {
    const onTool = vi.fn();
    renderWithProviders(
      <StudioToolbar project={project()} checks={[]} onEditDetails={vi.fn()} onTool={onTool} onCover={vi.fn()} settingCover={false} onExport={vi.fn()} />
    );
    fireEvent.click(screen.getByTestId('reel-studio-exports'));
    expect(onTool).toHaveBeenCalledWith('exports');
  });

  it('opens from the studio’s tools', () => {
    answerQuery(REEL_EXPORTS, { data: { reelExports: [] } });
    const tools = { dialog: 'exports', close: vi.fn() } as unknown as StudioTools;
    renderWithProviders(<StudioDialogs tools={tools} project={project()} actions={{} as ReelActions} />);
    expect(screen.getByTestId('reel-exports-dialog')).toBeInTheDocument();
  });
});
