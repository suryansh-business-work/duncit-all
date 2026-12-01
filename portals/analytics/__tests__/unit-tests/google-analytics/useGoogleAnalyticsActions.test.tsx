import { act } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GoogleAnalyticsSite } from '@duncit/gql-types';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { blankTag, toForm } from '../../../src/pages/google-analytics/google-analytics-site';
import { useGoogleAnalyticsActions } from '../../../src/pages/google-analytics/useGoogleAnalyticsActions';
import { mount } from '../../dom';
import { site, SITES, TECH_COPY } from '../../mocks/google-analytics';

const m = vi.hoisted(() => ({ save: vi.fn(), remove: vi.fn(), confirm: vi.fn() }));

// A far end that fails without an Error is something only a stand-in can do.
vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  useMutation: (doc: { definitions: Array<{ name?: { value: string } }> }) => [
    doc.definitions[0]?.name?.value === 'SaveGoogleAnalyticsSite' ? m.save : m.remove,
  ],
}));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
  useConfirm: () => m.confirm,
}));

type Actions = ReturnType<typeof useGoogleAnalyticsActions>;

/** Mounts the hook and hands back what it last returned. */
async function actionsFor(sites: readonly GoogleAnalyticsSite[]) {
  const held: { current: Actions | null } = { current: null };
  function Probe() {
    held.current = useGoogleAnalyticsActions(sites);
    return null;
  }
  await mount(<Probe />);
  return () => {
    if (!held.current) throw new Error('the hook did not run');
    return held.current;
  };
}

const ADS = { site: 'ADS', measurement_id: 'G-ABCDEF1234', enabled: true } as const;

beforeEach(() => {
  m.save.mockReset().mockResolvedValue({});
  m.remove.mockReset().mockResolvedValue({});
  m.confirm.mockReset().mockResolvedValue(true);
  vi.mocked(notifyError).mockClear();
  vi.mocked(notifySuccess).mockClear();
});

describe('the form a tag is edited in', () => {
  it('starts a website with no tag blank and switched on', () => {
    expect(blankTag('ADS')).toEqual({ site: 'ADS', measurement_id: '', enabled: true });
    expect(toForm(site({ site: 'ADS', measurement_id: null, enabled: false }))).toEqual(blankTag('ADS'));
  });

  it('starts a tag as it is stored', () => {
    expect(toForm(site({ enabled: false }))).toEqual({ site: 'MAIN', measurement_id: 'G-LIVE12345', enabled: false });
  });
});

describe('useGoogleAnalyticsActions', () => {
  it('opens a new tag on the first website without one', async () => {
    const actions = await actionsFor(SITES);
    expect(actions().canAdd).toBe(true);
    await act(async () => actions().openCreate());
    expect(actions().dialog).toEqual({ siteOptions: ['ADS'], lockSite: false, initial: blankTag('ADS') });
  });

  it('opens nothing when every website has a tag', async () => {
    const actions = await actionsFor([site()]);
    expect(actions().canAdd).toBe(false);
    await act(async () => actions().openCreate());
    expect(actions().dialog).toBeNull();
  });

  it('opens an edit on its own website, and closes it', async () => {
    const actions = await actionsFor(SITES);
    await act(async () => actions().openEdit(SITES[0]));
    expect(actions().dialog).toMatchObject({ lockSite: true, siteOptions: ['MAIN'] });
    await act(async () => actions().close());
    expect(actions().dialog).toBeNull();
  });

  it('says it could not save when the far end fails without saying why', async () => {
    m.save.mockRejectedValue('boom');
    const actions = await actionsFor(SITES);
    await act(async () => actions().openCreate());
    await act(async () => actions().submit(ADS));
    expect(actions().opError).toBe(TECH_COPY['tech.googleAnalytics.saveFailed']);
    expect(actions().saving).toBe(false);
    expect(actions().dialog).not.toBeNull();
  });

  it('says it could not remove when the far end fails without saying why', async () => {
    m.remove.mockRejectedValue('nope');
    const actions = await actionsFor(SITES);
    await act(async () => actions().remove(SITES[0]));
    expect(notifyError).toHaveBeenCalledWith(TECH_COPY['tech.googleAnalytics.removeFailed']);
  });

  it('asks before removing even a website whose id is missing', async () => {
    m.confirm.mockResolvedValue(false);
    const actions = await actionsFor(SITES);
    await act(async () => actions().remove(SITES[2]));
    expect(m.confirm).toHaveBeenCalledTimes(1);
    expect(m.remove).not.toHaveBeenCalled();
  });
});
