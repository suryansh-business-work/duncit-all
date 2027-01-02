import fs from 'node:fs';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route } from 'react-router';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { REEL_EXPORTS } from '../../src/pages/reels/export.queries';
import { REEL_PROJECT } from '../../src/pages/reels/queries';
import VideoGenerationPage from '../../src/pages/video-generation';
import ClipsTab, { usedClip } from '../../src/pages/video-generation/clips/ClipsTab';
import { totalTime } from '../../src/pages/video-generation/clips/useClips';
import { clock, gigabytes } from '../../src/pages/video-generation/copy';
import EditTab from '../../src/pages/video-generation/edit/EditTab';
import FinalTab from '../../src/pages/video-generation/final/FinalTab';
import VideoProjectPage from '../../src/pages/video-generation/project';
import * as q from '../../src/pages/video-generation/queries';
import { BRIDGE_VERSION, apiOrigin, bridgeCommand } from '../../src/pages/video-generation/setup/bridge';
import ModelList from '../../src/pages/video-generation/setup/ModelList';
import SetupGuide from '../../src/pages/video-generation/setup/SetupGuide';
import StatusCard from '../../src/pages/video-generation/status/StatusCard';
import { browserGpu, readableGpu } from '../../src/pages/video-generation/status/browserGpu';
import ThinkTab from '../../src/pages/video-generation/think/ThinkTab';
import { renderWithProviders } from '../testkit';
import { answerQuery, mutationOf, queryOptions, resetApollo } from '../mocks/reel-apollo-mock';
import { device, insights, job, lockedSetup, model, plan, scene, setup, share, video } from '../mocks/video.mock';

const confirm = vi.hoisted(() => vi.fn());

vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('../mocks/reel-apollo-mock')).hooks,
}));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
  useConfirm: () => confirm,
}));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: { user_id: 'u1' } }),
}));
vi.mock('@duncit/logs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@duncit/logs')>();
  return { ...actual, logs: { ...actual.logs, portal: { ...actual.logs.portal, marketing: { ...actual.logs.portal.marketing, error: vi.fn() } } } };
});

interface ActionOptions {
  onEdit: (row: q.VideoProject) => void;
  onDelete: (row: q.VideoProject) => void;
  edit: { ariaLabel: (row: q.VideoProject) => string };
}
vi.mock('@duncit/table', async () => ({
  ...(await import('./table-mock')),
  dateColumn: (options: object) => options,
  actionsColumn: ({ onEdit, onDelete, edit }: ActionOptions) => ({
    field: 'actions',
    cellRenderer: (row: q.VideoProject): ReactNode => (
      <>
        <button type="button" aria-label={edit.ariaLabel(row)} data-testid={`open-${row.id}`} onClick={() => onEdit(row)} />
        <button type="button" data-testid={`delete-${row.id}`} onClick={() => onDelete(row)} />
      </>
    ),
  }),
}));
vi.mock('../../src/pages/reels/studio/Studio', () => ({ default: ({ project }: { project: { id: string } }) => <div data-testid="studio">{project.id}</div> }));

const result = (document: Parameters<typeof mutationOf>[0], data: unknown) => mutationOf(document).mockResolvedValue({ data });
const sent = (document: Parameters<typeof mutationOf>[0]) => mutationOf(document).mock.calls.map(([options]) => options?.variables);
const type = (testId: string, value: string) => fireEvent.change(screen.getByTestId(testId), { target: { value } });

beforeEach(() => {
  resetApollo();
  confirm.mockReset().mockResolvedValue(true);
  vi.mocked(notifyError).mockClear();
  vi.mocked(notifySuccess).mockClear();
});
afterEach(() => vi.restoreAllMocks());

describe('small words', () => {
  it('reads times, memory and the browser’s graphics card', () => {
    expect([clock(245_000), clock(900), clock(0)]).toEqual(['4:05', '0:01', '0:00']);
    expect([gigabytes(16_311), gigabytes(8188)]).toEqual(['16', '8.0']);
    expect(readableGpu('ANGLE (NVIDIA, NVIDIA GeForce RTX 5060 Ti (0x00002D04) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('NVIDIA GeForce RTX 5060 Ti');
    expect(readableGpu('Apple M3')).toBe('Apple M3');
    expect(readableGpu('ANGLE (odd)')).toBe('');
  });

  it('asks WebGL for the card, and says nothing when the browser will not', () => {
    const doc = (context: unknown) => ({ createElement: () => ({ getContext: () => context }) }) as unknown as Document;
    expect(browserGpu(doc(null))).toBe('');
    expect(browserGpu(doc({ getExtension: () => null }))).toBe('');
    expect(browserGpu(doc({ getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 1 }), getParameter: () => 'Apple M3' }))).toBe('Apple M3');
    expect(browserGpu(doc({ getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 1 }), getParameter: () => null }))).toBe('');
  });

  it('builds the command from where the portal and the API are, with a code only the first time', () => {
    expect(apiOrigin('https://server.duncit.com/graphql')).toBe('https://server.duncit.com');
    expect(bridgeCommand('https://marketing.duncit.com', 'https://server.duncit.com/graphql', 'ABC', 'Mozilla/5.0 (X11; Linux x86_64)')).toBe(
      `npx --yes https://marketing.duncit.com/gpu-bridge/duncit-gpu-bridge-${BRIDGE_VERSION}.tgz start --code ABC --server https://server.duncit.com`
    );
    expect(bridgeCommand('https://marketing.duncit.com', 'https://server.duncit.com/graphql')).not.toContain('--code');
  });

  it.each([
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36', 'npx.cmd'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 'npx'],
    ['Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36', 'npx'],
  ])('starts with what the shells of %s can run: %s', (userAgent, npx) => {
    const pairing = bridgeCommand('https://marketing.duncit.com', 'https://server.duncit.com/graphql', 'ABC', userAgent);
    const again = bridgeCommand('https://marketing.duncit.com', 'https://server.duncit.com/graphql', '', userAgent);
    expect([pairing.split(' ')[0], again.split(' ')[0]]).toEqual([npx, npx]);
  });

  it('reads the computer from the browser when it is not told', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Windows NT 10.0; Win64; x64)');
    expect(bridgeCommand('https://marketing.duncit.com', 'https://server.duncit.com/graphql')).toMatch(/^npx.cmd --yes /);
  });

  it('names the version the bridge package really has', () => {
    const pkg = JSON.parse(fs.readFileSync('../../packages/gpu-bridge/package.json', 'utf8')) as { version: string };
    expect(BRIDGE_VERSION).toBe(pkg.version);
  });

  it('adds up a time only when every scene’s is known', () => {
    const estimates = new Map([['s1', { eta_ms: 1000 }], ['s2', { eta_ms: null }]]) as unknown as ReadonlyMap<string, q.VideoEstimate>;
    expect(totalTime(estimates, ['s1', 's1'])).toBe(2000);
    expect(totalTime(estimates, ['s1', 's2'])).toBeNull();
    expect(totalTime(estimates, ['gone'])).toBeNull();
    expect(totalTime(estimates, [])).toBeNull();
  });

  it('uses the picked clip of a scene, else its newest finished one', () => {
    const jobs = [job({ id: 'running', status: 'RUNNING' }), job({ id: 'newest' }), job({ id: 'older' })];
    expect(usedClip({ takes: [] }, 's1', jobs)).toBe('newest');
    expect(usedClip({ takes: [{ scene_id: 's1', job_id: 'older' }] }, 's1', jobs)).toBe('older');
    expect(usedClip({ takes: [] }, 's9', jobs)).toBe('');
  });
});

describe('the status card', () => {
  it('shows what the bridge measured', () => {
    renderWithProviders(<StatusCard setup={setup()} />);
    expect(screen.getByTestId('video-gate')).toHaveTextContent('Ready to generate');
    expect(screen.getByTestId('video-fact-gpu')).toHaveTextContent('NVIDIA GeForce RTX 5060 Ti');
    expect(screen.getByTestId('video-fact-vram')).toHaveTextContent('13 GB free of 16 GB');
    expect(screen.getByTestId('video-fact-cpu')).toHaveTextContent('Intel Core i9-14900K, 24 cores');
    expect(screen.getByTestId('video-fact-tier')).toHaveTextContent('High');
    expect(screen.getByTestId('video-fact-comfy')).toHaveTextContent('Connected: http://127.0.0.1:8188, version 0.42.1');
    expect(screen.getByTestId('video-fact-bridge')).toHaveTextContent('Connected, version 1.0.0');
  });

  it('says what is not known, what is wrong, and what ComfyUI is busy with', () => {
    const blank = device({
      online: false,
      hardware: { ...device().hardware, gpu_name: '', vram_total_mb: 0, cpu_name: '' },
      comfy: { connected: true, url: 'u', version: 'v', queue_running: 1, queue_pending: 2 },
    });
    const { rerender } = renderWithProviders(<StatusCard setup={setup({ ready: false, reasons: ['BRIDGE_OFFLINE'], device: blank })} />);
    expect(screen.getByTestId('video-gate')).toHaveTextContent('Generating is locked');
    expect(screen.getByRole('alert')).toHaveTextContent('asleep or offline');
    for (const fact of ['gpu', 'vram', 'cpu']) expect(screen.getByTestId(`video-fact-${fact}`)).toHaveTextContent('Not known yet');
    expect(screen.getByTestId('video-fact-bridge')).toHaveTextContent('Not connected');
    expect(screen.getByText('1 rendering, 2 waiting in ComfyUI')).toBeInTheDocument();
    rerender(<div />);
    renderWithProviders(<StatusCard setup={setup({ device: device({ comfy: { ...device().comfy, connected: false } }) })} />);
    expect(screen.getByTestId('video-fact-comfy')).toHaveTextContent('Not detected');
  });

  it('names the browser’s own card beside it', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 1 }), getParameter: () => 'Intel UHD' } as never);
    renderWithProviders(<StatusCard setup={lockedSetup()} />);
    expect(screen.getByText(/This browser draws with Intel UHD/)).toBeInTheDocument();
    expect(screen.queryByTestId('video-device-remove')).not.toBeInTheDocument();
  });

  it('removes a computer only on a yes', async () => {
    confirm.mockResolvedValueOnce(false);
    renderWithProviders(<StatusCard setup={setup()} />);
    fireEvent.click(screen.getByTestId('video-device-remove'));
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(sent(q.REMOVE_VIDEO_DEVICE)).toEqual([]);
    fireEvent.click(screen.getByTestId('video-device-remove'));
    await waitFor(() => expect(sent(q.REMOVE_VIDEO_DEVICE)).toEqual([{ id: 'd1' }]));
    expect(notifySuccess).toHaveBeenCalledWith('Computer removed');
  });
});

describe('the setup guide', () => {
  it('gives a command with a fresh code, and one to start again with', async () => {
    result(q.START_VIDEO_PAIRING, { startVideoGenPairing: { code: 'ABCDEFGHJK', expires_at: '2026-12-01T10:10:00Z' } });
    renderWithProviders(<SetupGuide reasons={['NO_DEVICE']} />);
    expect(screen.queryByTestId('video-bridge-command')).not.toBeInTheDocument();
    expect(screen.queryByText(/dedicated NVIDIA graphics card with at least 8 GB/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('video-pair'));
    const [first, again] = await screen.findAllByTestId('video-bridge-command');
    expect(first).toHaveTextContent('--code ABCDEFGHJK');
    expect(again).not.toHaveTextContent('--code');
    expect(screen.getByRole('link', { name: /Get ComfyUI Desktop/ })).toHaveAttribute('href', 'https://www.comfy.org/download');
  });

  it('says what hardware is needed when that is what is missing, and why a code could not be made', async () => {
    mutationOf(q.START_VIDEO_PAIRING).mockRejectedValue(new Error('You have paired 10 computers.'));
    renderWithProviders(<SetupGuide reasons={['LOW_VRAM']} />);
    expect(screen.getByText(/dedicated NVIDIA graphics card with at least 8 GB/)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('video-pair'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('You have paired 10 computers.'));
    expect(screen.queryByTestId('video-bridge-command')).not.toBeInTheDocument();
  });
});

describe('the models', () => {
  const missing = model({
    key: 'gguf',
    label: 'Wan 14B',
    installed: false,
    recommended: false,
    audio: true,
    custom_nodes: 'ComfyUI-GGUF',
    missing_nodes: ['UnetLoaderGGUF'],
    files: [{ folder: 'diffusion_models', name: 'wan.gguf', url: 'https://huggingface.co/gguf', size_gb: 10, installed: false }, { folder: 'vae', name: 'vae.safetensors', url: '', size_gb: 1, installed: false }],
  });

  it('say how each stands, and exactly what is missing and where it goes', () => {
    renderWithProviders(
      <ModelList ready models={[model(), missing, model({ key: 'big', fits: false, min_vram_mb: 24_000 }), model({ key: 'off', enabled: false, installed: false, missing_nodes: ['X'], custom_nodes: 'P' })]} />
    );
    expect(screen.getByTestId('video-model-wan22-5b')).toHaveTextContent('RecommendedInstalled');
    const row = within(screen.getByTestId('video-model-gguf'));
    expect(row.getByText('wan.gguf in models/diffusion_models')).toBeInTheDocument();
    expect(row.getAllByRole('link', { name: 'Download' })).toHaveLength(1);
    expect(row.getByText(/ComfyUI-GGUF node pack/)).toBeInTheDocument();
    expect(row.getByText('With sound')).toBeInTheDocument();
    expect(screen.getByTestId('video-model-big')).toHaveTextContent('Needs 23 GB of graphics memory');
    expect(screen.getByTestId('video-model-off')).toHaveTextContent('Switched off');
    expect(within(screen.getByTestId('video-model-off')).queryByText(/node pack/)).not.toBeInTheDocument();
  });

  it('measure the computer, only when it is ready', async () => {
    result(q.CALIBRATE_VIDEO, { calibrateVideoGen: { id: 'j', status: 'QUEUED' } });
    const { unmount } = renderWithProviders(<ModelList ready={false} models={[model()]} />);
    expect(screen.queryByTestId('video-calibrate-wan22-5b')).not.toBeInTheDocument();
    unmount();
    renderWithProviders(<ModelList ready models={[model()]} />);
    fireEvent.click(screen.getByTestId('video-calibrate-wan22-5b'));
    await waitFor(() => expect(sent(q.CALIBRATE_VIDEO)).toEqual([{ profile_key: 'wan22-5b' }]));
    expect(notifySuccess).toHaveBeenCalledWith('Measuring. It can take a few minutes.');
  });

  it('do not ask for a node pack that is already there', () => {
    renderWithProviders(<ModelList ready models={[model({ installed: false, custom_nodes: 'P', missing_nodes: [] })]} />);
    expect(screen.queryByText(/node pack/)).not.toBeInTheDocument();
  });
});

describe('the list page', () => {
  const open = (path = '/create/video-generation') =>
    renderWithProviders(<div />, {
      initialEntries: [path],
      routes: (
        <>
          <Route path="/create/video-generation" element={<VideoGenerationPage />} />
          <Route path="/create/video-generation/:projectId" element={<div data-testid="opened" />} />
        </>
      ),
    });

  it('waits, then shows the computer, the setup while locked, the models and the videos', async () => {
    answerQuery(q.VIDEO_SETUP, { loading: true });
    answerQuery(q.VIDEO_PROJECTS, { loading: true });
    const { unmount } = open();
    expect(screen.queryByTestId('video-status-card')).not.toBeInTheDocument();
    unmount();
    answerQuery(q.VIDEO_SETUP, { data: { videoGenSetup: lockedSetup() } });
    answerQuery(q.VIDEO_PROJECTS, { data: { videoGenProjects: [video(), video({ id: 'v2', name: 'Plain', plan: null, score: null })] } });
    open();
    expect(screen.getByTestId('video-setup-guide')).toBeInTheDocument();
    expect(screen.getByTestId('video-model-wan22-5b')).toBeInTheDocument();
    expect(await screen.findByTestId('open-v1')).toHaveAccessibleName('Actions for Pottery Sundays');
  });

  it('hides the setup once the computer is ready', () => {
    answerQuery(q.VIDEO_SETUP, { data: { videoGenSetup: setup() } });
    answerQuery(q.VIDEO_PROJECTS, { data: { videoGenProjects: [] } });
    open();
    expect(screen.queryByTestId('video-setup-guide')).not.toBeInTheDocument();
  });

  it('says why when the server cannot be read', () => {
    answerQuery(q.VIDEO_SETUP, { error: new Error('Access Denied') });
    answerQuery(q.VIDEO_PROJECTS, { error: new Error('Access Denied') });
    open();
    expect(screen.getAllByText('Access Denied')).toHaveLength(2);
  });

  it('creates a video from a whole brief and opens it', async () => {
    answerQuery(q.VIDEO_SETUP, { data: { videoGenSetup: setup() } });
    answerQuery(q.VIDEO_PROJECTS, { data: { videoGenProjects: [] } });
    result(q.CREATE_VIDEO_PROJECT, { createVideoGenProject: video({ id: 'new1' }) });
    open();
    fireEvent.click(screen.getByTestId('video-new'));
    expect(await screen.findByTestId('video-brief-submit')).toBeDisabled();
    type('video-brief-name', ' Pottery ');
    type('video-brief-idea', 'Sunday pottery pods');
    type('video-brief-length', '30');
    await waitFor(() => expect(screen.getByTestId('video-brief-submit')).toBeEnabled());
    fireEvent.click(screen.getByTestId('video-brief-submit'));
    expect(await screen.findByTestId('opened')).toBeInTheDocument();
    expect(sent(q.CREATE_VIDEO_PROJECT)[0]).toMatchObject({ input: { name: 'Pottery', idea: 'Sunday pottery pods', length_s: 30, platform: 'REELS', aspect: 'PORTRAIT' } });
  });

  it.each([
    ['video-brief-length', '5', 'A video runs 6 to 90 seconds'],
    ['video-brief-length', '', 'A video runs 6 to 90 seconds'],
    ['video-brief-length', '10.5', 'A video runs 6 to 90 seconds'],
    ['video-brief-link', 'http://duncit.com', 'Use a full link that starts with https://'],
    ['video-brief-link', 'duncit', 'Use a full link that starts with https://'],
    ['video-brief-idea', 'short', 'Describe the idea in at least 10 characters'],
    ['video-brief-idea', 'x'.repeat(2001), 'An idea is at most 2,000 characters'],
    ['video-brief-name', 'x'.repeat(81), 'A name is at most 80 characters'],
  ])('refuses %s %s', async (field, value, message) => {
    answerQuery(q.VIDEO_SETUP, { data: { videoGenSetup: setup() } });
    answerQuery(q.VIDEO_PROJECTS, { data: { videoGenProjects: [] } });
    open();
    fireEvent.click(screen.getByTestId('video-new'));
    await screen.findByTestId('video-brief-form');
    type(field, value);
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByTestId('video-brief-submit')).toBeDisabled();
  });

  it('keeps the dialog open when the server refuses, and closes it on cancel', async () => {
    answerQuery(q.VIDEO_SETUP, { data: { videoGenSetup: setup() } });
    answerQuery(q.VIDEO_PROJECTS, { data: { videoGenProjects: [] } });
    mutationOf(q.CREATE_VIDEO_PROJECT).mockRejectedValue(new Error('Give the video a name.'));
    open();
    fireEvent.click(screen.getByTestId('video-new'));
    await screen.findByTestId('video-brief-form');
    type('video-brief-name', 'Pottery');
    type('video-brief-idea', 'Sunday pottery pods');
    await waitFor(() => expect(screen.getByTestId('video-brief-submit')).toBeEnabled());
    fireEvent.click(screen.getByTestId('video-brief-submit'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Give the video a name.'));
    expect(screen.getByTestId('video-brief-form')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('video-brief-form')).not.toBeInTheDocument());
  });

  it('opens a row, and deletes one only on a yes', async () => {
    answerQuery(q.VIDEO_SETUP, { data: { videoGenSetup: setup() } });
    answerQuery(q.VIDEO_PROJECTS, { data: { videoGenProjects: [video()] } });
    open();
    confirm.mockResolvedValueOnce(false);
    fireEvent.click(await screen.findByTestId('delete-v1'));
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(sent(q.DELETE_VIDEO_PROJECT)).toEqual([]);
    fireEvent.click(screen.getByTestId('delete-v1'));
    await waitFor(() => expect(sent(q.DELETE_VIDEO_PROJECT)).toEqual([{ id: 'v1' }]));
    fireEvent.click(screen.getByTestId('open-v1'));
    expect(await screen.findByTestId('opened')).toBeInTheDocument();
  });
});

describe('one video’s page', () => {
  const open = (search = '') =>
    renderWithProviders(<div />, {
      initialEntries: [`/create/video-generation/v1${search}`],
      routes: (
        <>
          <Route path="/create/video-generation" element={<div data-testid="list" />} />
          <Route path="/create/video-generation/:projectId" element={<VideoProjectPage />} />
        </>
      ),
    });
  const answer = (project: q.VideoProject | null, gate = setup()) => {
    answerQuery(q.VIDEO_PROJECT, project ? { data: { videoGenProject: project } } : { error: new Error('That video no longer exists.') });
    answerQuery(q.VIDEO_SETUP, { data: { videoGenSetup: gate } });
    answerQuery(q.VIDEO_JOBS, { data: { videoGenJobs: [] } });
    answerQuery(q.VIDEO_SHARES, { data: { videoGenShares: [] } });
  };

  it('opens on Deep Think, and each tab on its own address', () => {
    answer(video());
    const { unmount } = open();
    expect(screen.getByTestId('video-think')).toBeInTheDocument();
    expect(screen.queryByTestId('video-setup-guide')).not.toBeInTheDocument();
    unmount();
    for (const [tab, id] of [['clips', 'video-clips'], ['edit', 'video-edit'], ['final', 'video-final']] as const) {
      const view = open(`?selectedtab_video=${tab}`);
      expect(screen.getByTestId(id)).toBeInTheDocument();
      view.unmount();
    }
  });

  it('reads the video again only while it is being planned', () => {
    answer(video({ plan_status: 'PLANNING' }));
    const { unmount } = open();
    expect(queryOptions.get(q.VIDEO_PROJECT)).toMatchObject({ pollInterval: 2500 });
    unmount();
    answer(video());
    open();
    expect(queryOptions.get(q.VIDEO_PROJECT)).toMatchObject({ pollInterval: 0 });
  });

  it('shows the setup while locked, and says when the video is gone', () => {
    answer(video(), lockedSetup());
    const { unmount } = open();
    expect(screen.getByTestId('video-setup-guide')).toBeInTheDocument();
    unmount();
    answer(null);
    open();
    expect(screen.getByText('That video no longer exists.')).toBeInTheDocument();
  });

  it('waits for the video and the computer', () => {
    answerQuery(q.VIDEO_PROJECT, { loading: true });
    answerQuery(q.VIDEO_SETUP, { loading: true });
    open();
    expect(screen.queryByTestId('video-think')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says why when the computer could not be read', () => {
    answerQuery(q.VIDEO_PROJECT, { data: { videoGenProject: video() } });
    answerQuery(q.VIDEO_SETUP, { error: new Error('no setup') });
    open();
    expect(screen.getByText('no setup')).toBeInTheDocument();
  });

  it('says a video is not there when there is nothing to show', () => {
    answerQuery(q.VIDEO_PROJECT, {});
    answerQuery(q.VIDEO_SETUP, { data: { videoGenSetup: setup() } });
    open();
    expect(screen.getByText('That video no longer exists.')).toBeInTheDocument();
  });

  it('changes the brief, and goes back to the list', async () => {
    answer(video());
    result(q.UPDATE_VIDEO_PROJECT, { updateVideoGenProject: video() });
    open();
    fireEvent.click(screen.getByTestId('video-brief-edit'));
    expect(await screen.findByTestId('video-brief-name')).toHaveValue('Pottery Sundays');
    type('video-brief-name', 'Clay nights');
    await waitFor(() => expect(screen.getByTestId('video-brief-submit')).toBeEnabled());
    fireEvent.click(screen.getByTestId('video-brief-submit'));
    await waitFor(() => expect(sent(q.UPDATE_VIDEO_PROJECT)[0]).toMatchObject({ id: 'v1', input: { name: 'Clay nights', cta_url: 'https://duncit.com/pods' } }));
    await waitFor(() => expect(screen.queryByTestId('video-brief-form')).not.toBeInTheDocument());
    mutationOf(q.UPDATE_VIDEO_PROJECT).mockRejectedValue(new Error('no'));
    fireEvent.click(screen.getByTestId('video-brief-edit'));
    await screen.findByTestId('video-brief-form');
    type('video-brief-name', 'Again');
    await waitFor(() => expect(screen.getByTestId('video-brief-submit')).toBeEnabled());
    fireEvent.click(screen.getByTestId('video-brief-submit'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('no'));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('video-brief-form')).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'All videos' }));
    expect(await screen.findByTestId('list')).toBeInTheDocument();
  });
});

describe('Deep Think', () => {
  it('starts at once the first time, and asks before replacing a plan', async () => {
    result(q.PLAN_VIDEO, { planVideoGen: video() });
    const { unmount } = renderWithProviders(<ThinkTab project={video({ plan: null, score: null, plan_status: 'NONE' })} />);
    expect(screen.getByText('Run Deep Think to plan the scenes.')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('video-think-run'));
    await waitFor(() => expect(sent(q.PLAN_VIDEO)).toEqual([{ id: 'v1' }]));
    expect(confirm).not.toHaveBeenCalled();
    unmount();
    confirm.mockResolvedValueOnce(false);
    renderWithProviders(<ThinkTab project={video()} />);
    fireEvent.click(screen.getByTestId('video-think-run'));
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(sent(q.PLAN_VIDEO)).toHaveLength(1);
  });

  it('says it is thinking, and why it could not finish', () => {
    const { unmount } = renderWithProviders(<ThinkTab project={video({ plan_status: 'PLANNING' })} />);
    expect(screen.getByRole('status')).toHaveTextContent('Thinking.');
    unmount();
    renderWithProviders(<ThinkTab project={video({ plan_status: 'FAILED', plan_error: 'AI is off.', plan: null })} />);
    expect(screen.getByRole('alert')).toHaveTextContent('AI is off.');
  });

  it('shows the plan and its marks, a mark it does not know by its own name, and no mark it does not have', () => {
    const { unmount } = renderWithProviders(<ThinkTab project={video()} />);
    expect(screen.getByTestId('video-score')).toHaveTextContent('83');
    expect(screen.getByRole('progressbar', { name: 'NEW_PART' })).toBeInTheDocument();
    expect(screen.getByText(/#duncit/)).toBeInTheDocument();
    expect(screen.getByText('warm')).toBeInTheDocument();
    unmount();
    renderWithProviders(<ThinkTab project={video({ score: null, plan: plan({ music_mood: '' }) })} />);
    expect(screen.getByText(/has no score/)).toBeInTheDocument();
    expect(screen.queryByText('Music')).not.toBeInTheDocument();
  });

  it('edits, adds and removes scenes, and saves them together', async () => {
    result(q.SAVE_VIDEO_SCENES, { saveVideoGenScenes: video() });
    renderWithProviders(<ThinkTab project={video()} />);
    expect(screen.getByTestId('video-scenes-save')).toBeDisabled();
    type('video-scene-prompt-0', 'A cup on a table, static camera');
    fireEvent.click(screen.getByTestId('video-scene-add'));
    await screen.findByTestId('video-scene-2');
    fireEvent.click(screen.getByRole('button', { name: 'Remove scene 3' }));
    await waitFor(() => expect(screen.queryByTestId('video-scene-2')).not.toBeInTheDocument());
    type('video-scene-seconds-1', '6');
    await waitFor(() => expect(screen.getByTestId('video-scenes-save')).toBeEnabled());
    fireEvent.click(screen.getByTestId('video-scenes-save'));
    await waitFor(() => expect(sent(q.SAVE_VIDEO_SCENES)).toHaveLength(1));
    expect(sent(q.SAVE_VIDEO_SCENES)[0]).toMatchObject({ id: 'v1', scenes: [{ id: 's1', visual_prompt: 'A cup on a table, static camera', seconds: 4 }, { id: 's2', seconds: 6 }] });
  });

  it('refuses a scene with no shot or an impossible length, and keeps the last scene', async () => {
    renderWithProviders(<ThinkTab project={video({ plan: plan({ scenes: [scene()] }) })} />);
    expect(screen.queryByRole('button', { name: 'Remove scene 1' })).not.toBeInTheDocument();
    type('video-scene-prompt-0', ' ');
    expect(await screen.findByText('Describe the shot')).toBeInTheDocument();
    type('video-scene-seconds-0', '30');
    expect(await screen.findByText('A scene runs 2 to 8 seconds')).toBeInTheDocument();
    expect(screen.getByTestId('video-scenes-save')).toBeDisabled();
  });
});

describe('the clips', () => {
  const estimate = (over: Partial<q.VideoEstimate> = {}): q.VideoEstimate => ({ scene_id: 's1', width: 480, height: 832, duration_ms: 3875, eta_ms: 60_000, notes: [], ...over });
  const answer = (jobs: q.VideoJob[], estimates: q.VideoEstimate[] = []) => {
    answerQuery(q.VIDEO_JOBS, { data: { videoGenJobs: jobs } });
    answerQuery(q.VIDEO_ESTIMATE, { data: { videoGenEstimate: estimates } });
    answerQuery(q.VIDEO_JOB_PREVIEW, { data: { videoGenJob: { id: 'j1', preview: 'data:image/jpeg;base64,AAAA' } } });
  };

  it('need a plan', () => {
    answer([]);
    renderWithProviders(<ClipsTab project={video({ plan: null })} setup={setup()} />);
    expect(screen.getByText(/Run Deep Think first/)).toBeInTheDocument();
  });

  it('say what one costs in time before they are generated, and generate only on a yes', async () => {
    answer([], [estimate(), estimate({ scene_id: 's2', eta_ms: 120_000, notes: ['TILED_DECODE', 'SOMETHING_NEW'] })]);
    result(q.GENERATE_VIDEO_CLIPS, { generateVideoGenClips: [] });
    renderWithProviders(<ClipsTab project={video()} setup={setup()} />);
    expect(screen.getByText(/480×832, 3.9 s · About 1:00 on this computer/)).toBeInTheDocument();
    expect(screen.getByText(/decoded in tiles to save memory · SOMETHING_NEW/)).toBeInTheDocument();
    confirm.mockResolvedValueOnce(false);
    fireEvent.click(screen.getByTestId('video-generate-all'));
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(confirm.mock.calls[0][0].message).toContain('About 3:00 on this computer.');
    expect(sent(q.GENERATE_VIDEO_CLIPS)).toEqual([]);
    fireEvent.change(screen.getByTestId('video-quality'), { target: { value: 'FINAL' } });
    fireEvent.click(screen.getByTestId('video-generate-s2'));
    await waitFor(() => expect(sent(q.GENERATE_VIDEO_CLIPS)).toEqual([{ id: 'v1', scene_ids: ['s2'], quality: 'FINAL', profile_key: 'wan22-5b' }]));
    expect(notifySuccess).toHaveBeenCalledWith('Clips are in the queue');
  });

  it('say the time is not known rather than guess it', async () => {
    answer([], [estimate({ eta_ms: null })]);
    renderWithProviders(<ClipsTab project={video()} setup={setup()} />);
    fireEvent.click(screen.getByTestId('video-generate-all'));
    await waitFor(() => expect(confirm).toHaveBeenCalled());
    expect(confirm.mock.calls[0][0].message).toContain('The time is not known yet');
  });

  it('cannot be generated while locked, or with no model installed', () => {
    answer([]);
    const { unmount } = renderWithProviders(<ClipsTab project={video()} setup={setup({ ready: false, reasons: ['COMFY_NOT_DETECTED'] })} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Open ComfyUI');
    expect(screen.getByTestId('video-generate-all')).toBeDisabled();
    expect(screen.getByTestId('video-generate-s1')).toBeDisabled();
    unmount();
    renderWithProviders(<ClipsTab project={video()} setup={setup({ models: [model({ installed: false })] })} />);
    expect(screen.getByText(/Install the recommended model/)).toBeInTheDocument();
    expect(screen.queryByTestId('video-model')).not.toBeInTheDocument();
    expect(queryOptions.get(q.VIDEO_ESTIMATE)).toMatchObject({ skip: true });
  });

  it('are made with the model that was chosen', async () => {
    answer([]);
    const models = [model({ recommended: false }), model({ key: 'wan21-1.3b', label: 'Wan 1.3B', recommended: false })];
    renderWithProviders(<ClipsTab project={video()} setup={setup({ models })} />);
    expect(screen.getByTestId('video-model')).toHaveValue('wan22-5b');
    fireEvent.change(screen.getByTestId('video-model'), { target: { value: 'wan21-1.3b' } });
    fireEvent.click(screen.getByTestId('video-generate-s1'));
    await waitFor(() => expect(sent(q.GENERATE_VIDEO_CLIPS)[0]).toMatchObject({ profile_key: 'wan21-1.3b' }));
  });

  it('are followed while they render, with the step, the queue and the live frame', () => {
    answer([job({ status: 'RUNNING', phase: 'SAMPLING', step: 6, steps: 12, queue_position: 2 })]);
    renderWithProviders(<ClipsTab project={video()} setup={setup()} />);
    const card = within(screen.getByTestId('video-job-j1'));
    expect(card.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
    expect(card.getByText('Drawing the frames · Step 6 of 12 · 2 ahead of it in ComfyUI')).toBeInTheDocument();
    expect(card.getByTestId('video-preview-j1')).toHaveAttribute('src', 'data:image/jpeg;base64,AAAA');
    expect(queryOptions.get(q.VIDEO_JOBS)).toMatchObject({ pollInterval: 2000 });
  });

  it('show the phase alone when there is no step to count, and nothing it has no words for', () => {
    answer([job({ status: 'RUNNING', phase: 'LOADING', steps: 0 }), job({ id: 'j2', status: 'RUNNING', phase: 'NEW_PHASE', steps: 0 }), job({ id: 'j3', status: 'QUEUED', phase: 'QUEUED' })]);
    answerQuery(q.VIDEO_JOB_PREVIEW, { data: { videoGenJob: { id: 'j1', preview: null } } });
    renderWithProviders(<ClipsTab project={video()} setup={setup()} />);
    expect(within(screen.getByTestId('video-job-j1')).getByRole('progressbar')).not.toHaveAttribute('aria-valuenow');
    expect(within(screen.getByTestId('video-job-j2')).queryByText(/NEW_PHASE/)).not.toBeInTheDocument();
    expect(within(screen.getByTestId('video-job-j3')).queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('have no live frame until ComfyUI sent one', () => {
    answer([job({ status: 'RUNNING', phase: 'SAMPLING', step: 1, steps: 12 })]);
    answerQuery(q.VIDEO_JOB_PREVIEW, { data: { videoGenJob: { id: 'j1', preview: null } } });
    renderWithProviders(<ClipsTab project={video()} setup={setup()} />);
    expect(screen.queryByTestId('video-preview-j1')).not.toBeInTheDocument();
  });

  it('are played, picked, cancelled and tried again', async () => {
    answer([
      job(),
      job({ id: 'j2', step_downs: 1 }),
      job({ id: 'j3', status: 'RUNNING' }),
      job({ id: 'j4', status: 'FAILED', error: 'CUDA out of memory', url: null }),
      job({ id: 'j5', scene_id: 's2', status: 'CANCELLED', url: null }),
      job({ id: 'j6', scene_id: 's2', url: null }),
    ]);
    renderWithProviders(<ClipsTab project={video({ takes: [{ scene_id: 's1', job_id: 'j2' }] })} setup={setup()} />);
    expect(screen.getByTestId('video-clip-j1')).toHaveAttribute('src', 'https://server.duncit.com/media/j1.mp4');
    expect(within(screen.getByTestId('video-job-j1')).getByText('Rendered in 4:05 on RTX 5060 Ti')).toBeInTheDocument();
    expect(within(screen.getByTestId('video-job-j2')).getByText('Used in the edit')).toBeInTheDocument();
    expect(within(screen.getByTestId('video-job-j2')).getByText(/Made smaller/)).toBeInTheDocument();
    expect(within(screen.getByTestId('video-job-j4')).getByRole('alert')).toHaveTextContent('CUDA out of memory');
    fireEvent.click(screen.getByTestId('video-pick-j1'));
    fireEvent.click(screen.getByTestId('video-cancel-j3'));
    fireEvent.click(screen.getByTestId('video-retry-j4'));
    fireEvent.click(screen.getByTestId('video-retry-j5'));
    await waitFor(() => expect(sent(q.RETRY_VIDEO_JOB)).toEqual([{ id: 'j4' }, { id: 'j5' }]));
    expect(sent(q.PICK_VIDEO_TAKE)).toEqual([{ id: 'v1', scene_id: 's1', job_id: 'j1' }]);
    expect(sent(q.CANCEL_VIDEO_JOB)).toEqual([{ id: 'j3' }]);
  });

  it('wait for the server, and say why it could not be read', () => {
    answerQuery(q.VIDEO_JOBS, { loading: true });
    answerQuery(q.VIDEO_ESTIMATE, {});
    const { unmount } = renderWithProviders(<ClipsTab project={video()} setup={setup()} />);
    expect(screen.queryByTestId('video-clips')).not.toBeInTheDocument();
    unmount();
    answerQuery(q.VIDEO_JOBS, { error: new Error('offline') });
    renderWithProviders(<ClipsTab project={video()} setup={setup()} />);
    expect(screen.getByText('offline')).toBeInTheDocument();
  });
});

describe('the edit', () => {
  it('is built the first time without asking, and shown in the studio', async () => {
    result(q.BUILD_VIDEO_REEL, { buildVideoGenReel: video({ reel_project_id: 'r1' }) });
    const { unmount } = renderWithProviders(<EditTab project={video()} />);
    expect(screen.queryByTestId('studio')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('video-build'));
    await waitFor(() => expect(sent(q.BUILD_VIDEO_REEL)).toEqual([{ id: 'v1' }]));
    expect(confirm).not.toHaveBeenCalled();
    unmount();
    answerQuery(REEL_PROJECT, { data: { reelProject: { id: 'r1' } } });
    renderWithProviders(<EditTab project={video({ reel_project_id: 'r1' })} />);
    expect(await screen.findByTestId('studio')).toHaveTextContent('r1');
    expect(screen.getByRole('link', { name: 'Open in Reel Studio' })).toHaveAttribute('href', '/studio/reels/r1');
  });

  it('is built again only on a yes', async () => {
    answerQuery(REEL_PROJECT, { data: { reelProject: { id: 'r1' } } });
    confirm.mockResolvedValueOnce(false);
    renderWithProviders(<EditTab project={video({ reel_project_id: 'r1' })} />);
    fireEvent.click(screen.getByTestId('video-build'));
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(sent(q.BUILD_VIDEO_REEL)).toEqual([]);
  });

  it('waits for its reel, and says nothing more when the build answered with nothing', async () => {
    answerQuery(REEL_PROJECT, { loading: true });
    mutationOf(q.BUILD_VIDEO_REEL).mockResolvedValue({});
    renderWithProviders(<EditTab project={video({ reel_project_id: 'r1' })} />);
    fireEvent.click(screen.getByTestId('video-build'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('The edit is ready'));
    expect(screen.queryByTestId('studio')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it('says when its reel was deleted', async () => {
    answerQuery(REEL_PROJECT, { data: { reelProject: null } });
    renderWithProviders(<EditTab project={video({ reel_project_id: 'r1' })} />);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

describe('the finished video', () => {
  const exported = { id: 'e1', status: 'READY', file_name: 'pottery.mp4', width: 1080, height: 1920, duration_ms: 15_000, size_bytes: 1024, download_url: 'https://server.duncit.com/app-builds/reel-exports/a.mp4' };
  const answer = (exports: object[], shares: q.VideoShare[], jobs: q.VideoJob[] = [job()]) => {
    answerQuery(REEL_EXPORTS, { data: { reelExports: exports } });
    answerQuery(q.VIDEO_SHARES, { data: { videoGenShares: shares } });
    answerQuery(q.VIDEO_JOBS, { data: { videoGenJobs: jobs } });
  };
  const show = (over: Partial<q.VideoProject> = { reel_project_id: 'r1' }) => renderWithProviders(<FinalTab project={video(over)} />);

  it('lists only finished exports, and shares one privately', async () => {
    answer([exported, { ...exported, id: 'e2', status: 'RENDERING' }, { ...exported, id: 'e3', download_url: null }], []);
    result(q.CREATE_VIDEO_SHARE, { createVideoGenShare: share() });
    show();
    expect(screen.getByTestId('video-export-e1')).toHaveTextContent('1080×1920, 0:15');
    expect(screen.queryByTestId('video-export-e2')).not.toBeInTheDocument();
    expect(screen.queryByTestId('video-export-e3')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('video-share-new-e1'));
    await waitFor(() => expect(sent(q.CREATE_VIDEO_SHARE)).toEqual([{ project_id: 'v1', export_id: 'e1', input: {} }]));
    expect(notifySuccess).toHaveBeenCalledWith(expect.stringContaining('private until you make it public'));
  });

  it('asks for no exports before there is a reel', () => {
    answer([], []);
    answerQuery(REEL_EXPORTS, {});
    show({ reel_project_id: null });
    expect(queryOptions.get(REEL_EXPORTS)).toMatchObject({ skip: true });
    expect(screen.getByText(/No finished export yet/)).toBeInTheDocument();
  });

  it('gives a public video’s links, figures and how it was made, and shares an export once', () => {
    answer([exported], [share()]);
    show();
    expect(screen.queryByTestId('video-share-new-e1')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'https://duncit.com/watch/pottery-1' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'https://duncit.com/Ab3xY9Zq' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Link clicks in detail' })).toHaveAttribute('href', '/short-links/sl1');
    expect(screen.getByTestId('video-figure-engagement')).toHaveTextContent('75%');
    expect(screen.getByTestId('video-figure-watch')).toHaveTextContent('0:05');
    expect(screen.getByRole('progressbar', { name: 'At 100% of the video: 25%' })).toBeInTheDocument();
    expect(screen.getByTestId('video-figure-render')).toHaveTextContent('4:05');
    expect(screen.getByTestId('video-figure-score')).toHaveTextContent('83');
  });

  it('shows nothing rather than zero where nothing was measured, and no link of a private video', () => {
    const none = insights({ views: 0, average_watch_ms: null, engagement_rate: null, completion_rate: null, retention: [] });
    answer([exported], [share({ visibility: 'PRIVATE', short_link_id: null, download_url: null, insights: none })], []);
    show({ reel_project_id: 'r1', score: null });
    expect(screen.queryByRole('link', { name: /watch\/pottery/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Link clicks in detail' })).not.toBeInTheDocument();
    for (const key of ['watch', 'engagement', 'completion', 'model', 'gpu', 'render', 'score']) expect(screen.getByTestId(`video-figure-${key}`)).toHaveTextContent('—');
    expect(screen.getByText('Nobody has watched it yet.')).toBeInTheDocument();
  });

  it('shows no short link before there is one', () => {
    answer([exported], [share({ short_url: null })]);
    show();
    expect(screen.queryByText(/Short link/)).not.toBeInTheDocument();
  });

  it.each([
    ['PUBLIC', false, share({ visibility: 'PUBLIC' }), 'The video is public'],
    ['PUBLIC', false, share({ visibility: 'PRIVATE', awaiting_approval: true }), 'Asked a manager to approve. It stays private until then.'],
    ['PRIVATE', true, share({ visibility: 'PRIVATE' }), 'The video is private'],
  ] as const)('is made %s from a switch, and says what happened', async (wanted, from, after, message) => {
    answer([exported], [share({ visibility: from ? 'PUBLIC' : 'PRIVATE' })]);
    result(q.SET_VIDEO_SHARE_VISIBILITY, { setVideoGenShareVisibility: after });
    show();
    fireEvent.click(screen.getByRole('switch', { name: 'Public: anyone with the link can watch' }));
    await waitFor(() => expect(sent(q.SET_VIDEO_SHARE_VISIBILITY)).toEqual([{ id: 'sh1', visibility: wanted }]));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(message));
  });

  it('stays on its switch while a manager is asked, and says why a change was refused', async () => {
    answer([exported], [share({ visibility: 'PRIVATE', awaiting_approval: true })]);
    mutationOf(q.SET_VIDEO_SHARE_VISIBILITY).mockRejectedValue(new Error('already waiting'));
    show();
    const toggle = screen.getByRole('switch');
    expect(toggle).toBeChecked();
    expect(screen.getByRole('alert')).toHaveTextContent('Waiting for a manager');
    fireEvent.click(toggle);
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('already waiting'));
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('changes what its page says, within what the server takes', async () => {
    answer([exported], [share()]);
    result(q.UPDATE_VIDEO_SHARE, { updateVideoGenShare: share() });
    show();
    fireEvent.click(screen.getByTestId('video-share-edit-sh1'));
    await screen.findByTestId('video-share-form');
    expect(screen.getByText('Shown on the watch page with the title.')).toBeInTheDocument();
    expect(screen.getByText('The button on the watch page shows only when it has both words and a link.')).toBeInTheDocument();
    expect(screen.getByText('Where the button goes. It starts with https://.')).toBeInTheDocument();
    type('video-share-title', ' ');
    expect(await screen.findByText('Give the page a title')).toBeInTheDocument();
    type('video-share-title', 'Clay nights');
    type('video-share-link', 'ftp://x');
    expect(await screen.findByText('Use a full link that starts with https://')).toBeInTheDocument();
    type('video-share-link', '');
    await waitFor(() => expect(screen.getByTestId('video-share-submit')).toBeEnabled());
    fireEvent.click(screen.getByTestId('video-share-submit'));
    await waitFor(() => expect(sent(q.UPDATE_VIDEO_SHARE)[0]).toMatchObject({ id: 'sh1', input: { title: 'Clay nights', cta_url: '' } }));
    await waitFor(() => expect(screen.queryByTestId('video-share-form')).not.toBeInTheDocument());
  });

  it('keeps the page’s dialog when the server refuses, and closes it on cancel', async () => {
    answer([exported], [share()]);
    mutationOf(q.UPDATE_VIDEO_SHARE).mockRejectedValue(new Error('no'));
    show();
    fireEvent.click(screen.getByTestId('video-share-edit-sh1'));
    await screen.findByTestId('video-share-form');
    await waitFor(() => expect(screen.getByTestId('video-share-submit')).toBeEnabled());
    fireEvent.click(screen.getByTestId('video-share-submit'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('no'));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('video-share-form')).not.toBeInTheDocument());
  });

  it('is removed only on a yes', async () => {
    answer([exported], [share()]);
    show();
    confirm.mockResolvedValueOnce(false);
    fireEvent.click(screen.getByTestId('video-share-remove-sh1'));
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(sent(q.DELETE_VIDEO_SHARE)).toEqual([]);
    await act(async () => {
      fireEvent.click(screen.getByTestId('video-share-remove-sh1'));
    });
    await waitFor(() => expect(sent(q.DELETE_VIDEO_SHARE)).toEqual([{ id: 'sh1' }]));
  });

  it('waits for the server, and says why it could not be read', () => {
    answer([], []);
    answerQuery(REEL_EXPORTS, { error: new Error('no exports') });
    answerQuery(q.VIDEO_SHARES, { error: new Error('no shares') });
    const { unmount } = show();
    expect(screen.getByText('no exports')).toBeInTheDocument();
    expect(screen.getByText('no shares')).toBeInTheDocument();
    unmount();
    answerQuery(REEL_EXPORTS, { loading: true });
    answerQuery(q.VIDEO_SHARES, { loading: true });
    show();
    expect(screen.queryByText(/No finished export/)).not.toBeInTheDocument();
  });
});
