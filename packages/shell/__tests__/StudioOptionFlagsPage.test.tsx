/**
 * Studio Options — the staff console's switch for every option of one studio.
 * What matters: the options are listed under the same groups and in the same
 * order partners see them, each with the flag it writes; hiding asks first and
 * showing does not; a refused save says so and logs why; and the page has an
 * honest loading, error and not-yet-seeded state.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STUDIO_OPTION_LIST, studioOptionFlagKey, type PartnerStudioMode } from '@duncit/utils';
import type { StudioOptionFlag } from '../src/studio-flags/queries';

const h = vi.hoisted(() => ({
  useQuery: vi.fn(),
  setFlag: vi.fn(),
  refetch: vi.fn(),
  confirm: vi.fn(),
  notifySuccess: vi.fn(),
  notifyError: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));

vi.mock('@apollo/client/react', () => ({
  useQuery: h.useQuery,
  useMutation: () => [h.setFlag],
}));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  useConfirm: () => h.confirm,
  notifySuccess: h.notifySuccess,
  notifyError: h.notifyError,
}));
vi.mock('@duncit/logs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/logs')>()),
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: h.warn, error: h.error }),
}));

const { StudioOptionFlagsPage } = await import('../src/studio-flags/StudioOptionFlagsPage');
const queries = await import('../src/studio-flags/queries');

const flagsOf = (studio: PartnerStudioMode, off: string[] = []): StudioOptionFlag[] =>
  STUDIO_OPTION_LIST[studio].map((option, index) => {
    const key = studioOptionFlagKey(studio, option.key);
    return { id: `f${index}`, key, name: key, description: '', enabled: !off.includes(key) };
  });

const serve = (state: { data?: { studioOptionFlags: StudioOptionFlag[] }; loading?: boolean; error?: Error }) =>
  h.useQuery.mockReturnValue({ loading: false, refetch: h.refetch, ...state });

const rowOf = (key: string) => screen.getByTestId(`studio-flag-${key}`);
const switchOf = (key: string) => within(rowOf(key)).getByRole('switch');

beforeEach(() => {
  vi.clearAllMocks();
  h.setFlag.mockResolvedValue({});
  h.refetch.mockResolvedValue({});
  h.confirm.mockResolvedValue(true);
});

describe('StudioOptionFlagsPage', () => {
  it('reads the studio\'s own flags and lists every option under its group, in Studio order', () => {
    serve({ data: { studioOptionFlags: flagsOf('CLUB') } });
    render(<StudioOptionFlagsPage studio="CLUB" />);

    expect(h.useQuery).toHaveBeenCalledWith(queries.STUDIO_OPTION_FLAGS, expect.objectContaining({ variables: { studio: 'CLUB' } }));
    expect(screen.getByRole('heading', { name: 'Studio Options' })).toBeInTheDocument();
    expect(screen.getByText(/every club admin/)).toBeInTheDocument();
    const rows = screen.getAllByTestId(/^studio-flag-/).map((row) => row.dataset.testid);
    expect(rows).toEqual(STUDIO_OPTION_LIST.CLUB.map((option) => `studio-flag-${studioOptionFlagKey('CLUB', option.key)}`));
    expect(screen.getByRole('heading', { name: 'Requests' })).toBeInTheDocument();
    expect(within(rowOf('studio_club_monitoring')).getByText('Pod Monitoring (AI)')).toBeInTheDocument();
    expect(within(rowOf('studio_club_monitoring')).getByText('Feature flag: studio_club_monitoring')).toBeInTheDocument();
    expect(switchOf('studio_club_monitoring')).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Show Pod Monitoring (AI)' })).toBe(switchOf('studio_club_monitoring'));
  });

  it('marks a hidden option and leaves its switch off', () => {
    serve({ data: { studioOptionFlags: flagsOf('ECOMM', ['studio_brand_returns']) } });
    render(<StudioOptionFlagsPage studio="ECOMM" />);

    expect(switchOf('studio_brand_returns')).not.toBeChecked();
    expect(within(rowOf('studio_brand_returns')).getByText('Hidden')).toBeInTheDocument();
    expect(within(rowOf('studio_brand_orders')).queryByText('Hidden')).toBeNull();
  });

  it('asks before hiding an option, then saves it and says so', async () => {
    serve({ data: { studioOptionFlags: flagsOf('VENUE') } });
    render(<StudioOptionFlagsPage studio="VENUE" />);

    await act(async () => fireEvent.click(switchOf('studio_venue_food_menu')));

    expect(h.confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Hide Food Menu?', confirmLabel: 'Hide', destructive: true }));
    expect(h.setFlag).toHaveBeenCalledWith({ variables: { studio: 'VENUE', key: 'studio_venue_food_menu', enabled: false } });
    expect(h.notifySuccess).toHaveBeenCalledWith('Food Menu is hidden.');
  });

  it('changes nothing when the hide is cancelled', async () => {
    h.confirm.mockResolvedValue(false);
    serve({ data: { studioOptionFlags: flagsOf('VENUE') } });
    render(<StudioOptionFlagsPage studio="VENUE" />);

    await act(async () => fireEvent.click(switchOf('studio_venue_food_menu')));

    expect(h.setFlag).not.toHaveBeenCalled();
    expect(h.notifySuccess).not.toHaveBeenCalled();
  });

  it('shows a hidden option again without asking', async () => {
    serve({ data: { studioOptionFlags: flagsOf('HOST', ['studio_host_create']) } });
    render(<StudioOptionFlagsPage studio="HOST" />);

    await act(async () => fireEvent.click(switchOf('studio_host_create')));

    expect(h.confirm).not.toHaveBeenCalled();
    expect(h.setFlag).toHaveBeenCalledWith({ variables: { studio: 'HOST', key: 'studio_host_create', enabled: true } });
    expect(h.notifySuccess).toHaveBeenCalledWith('Create a Pod is shown.');
  });

  it('says the save failed and logs the refusal, leaving the switch usable', async () => {
    const refusal = new Error('Access Denied');
    h.setFlag.mockRejectedValue(refusal);
    serve({ data: { studioOptionFlags: flagsOf('HOST', ['studio_host_create']) } });
    render(<StudioOptionFlagsPage studio="HOST" />);

    await act(async () => fireEvent.click(switchOf('studio_host_create')));

    expect(h.notifyError).toHaveBeenCalledWith('Create a Pod could not be saved. Try again.');
    expect(h.error).toHaveBeenCalledWith('StudioOptionFlagsPage', 'setStudioOptionFlag', expect.objectContaining({ error: refusal, key: 'studio_host_create' }));
    expect(switchOf('studio_host_create')).not.toBeDisabled();
  });

  it('logs a confirm dialog that fails instead of losing it', async () => {
    const broken = new Error('dialog gone');
    h.confirm.mockRejectedValue(broken);
    serve({ data: { studioOptionFlags: flagsOf('VENUE') } });
    render(<StudioOptionFlagsPage studio="VENUE" />);

    await act(async () => fireEvent.click(switchOf('studio_venue_pods')));

    expect(h.setFlag).not.toHaveBeenCalled();
    expect(h.error).toHaveBeenCalledWith('StudioOptionFlagsPage', 'confirm', expect.objectContaining({ error: broken, key: 'studio_venue_pods' }));
  });

  it('keeps a flag the server has not created yet switched off and disabled', () => {
    const flags = flagsOf('CLUB').filter((flag) => flag.key !== 'studio_club_clubs');
    serve({ data: { studioOptionFlags: flags } });
    render(<StudioOptionFlagsPage studio="CLUB" />);

    expect(switchOf('studio_club_clubs')).toBeDisabled();
    expect(within(rowOf('studio_club_clubs')).getByText('Not created on this server yet')).toBeInTheDocument();
  });

  it('shows a spinner while the flags load', () => {
    serve({ loading: true });
    render(<StudioOptionFlagsPage studio="VENUE" />);

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.queryByTestId(/^studio-flag-/)).toBeNull();
  });

  it('says the flags could not be loaded and retries on request, logging a failed retry', async () => {
    const down = new Error('offline');
    h.refetch.mockRejectedValue(down);
    serve({ error: new Error('network') });
    render(<StudioOptionFlagsPage studio="ECOMM" />);

    expect(screen.getByText('The Studio options could not be loaded.')).toBeInTheDocument();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Try again' })));

    expect(h.refetch).toHaveBeenCalled();
    expect(h.warn).toHaveBeenCalledWith('StudioOptionFlagsPage', 'refetch', { error: down, studio: 'ECOMM' });
  });
});
