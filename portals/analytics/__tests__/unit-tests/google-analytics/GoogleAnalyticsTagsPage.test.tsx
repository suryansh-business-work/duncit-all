import { act } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter, useLocation } from 'react-router';
import { GraphQLError } from 'graphql';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import type { GoogleAnalyticsSite } from '@duncit/gql-types';
import GoogleAnalyticsTagsPage from '../../../src/pages/google-analytics/GoogleAnalyticsTagsPage';
import { tagStatus } from '../../../src/pages/google-analytics/google-analytics-copy';
import {
  DELETE_GOOGLE_ANALYTICS_SITE,
  GOOGLE_ANALYTICS_SITES,
  SAVE_GOOGLE_ANALYTICS_SITE,
} from '../../../src/pages/google-analytics/queries';
import { byTestId, click, mount, queryTestId, typeInto, waitUntil } from '../../dom';
import { COPY } from '../../mocks/analytics';
import { site, SITES, sitesMock, TECH_COPY } from '../../mocks/google-analytics';

const confirm = vi.hoisted(() => vi.fn());

vi.mock('@duncit/table', () => import('../../mocks/table'));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
  useConfirm: () => confirm,
}));

function Address() {
  const { pathname, search } = useLocation();
  return <div data-testid="address">{`${pathname}${search}`}</div>;
}

const open = (mocks: MockedResponse[]) =>
  mount(
    <MemoryRouter initialEntries={['/google-analytics/tags']}>
      <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
        <GoogleAnalyticsTagsPage />
      </MockedProvider>
      <Address />
    </MemoryRouter>,
  );

const rows = () => [...document.querySelectorAll<HTMLElement>('[data-testid="table-row"]')];
const rowWith = (text: string) => {
  const found = rows().find((row) => row.textContent?.includes(text));
  if (!found) throw new Error(`no row with "${text}"`);
  return found;
};
const listed = () => waitUntil(() => expect(rows()).toHaveLength(SITES.length));
const idInput = () => byTestId('google-analytics-site-measurement-id').querySelector('input') as HTMLInputElement;
const saveForm = () => click(byTestId('google-analytics-site-save'));

/** Picks a website in the form's select, which opens on a press rather than a click. */
async function pickWebsite(label: string) {
  const combobox = byTestId('google-analytics-site-website').querySelector('[role="combobox"]');
  await act(async () => {
    combobox?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
  });
  await waitUntil(() => expect(document.querySelector('[role="option"]')).not.toBeNull());
  const options = [...document.querySelectorAll<HTMLElement>('[role="option"]')];
  expect(options.map((option) => option.textContent)).toEqual([
    TECH_COPY['tech.googleAnalytics.sites.ADS'],
    TECH_COPY['tech.googleAnalytics.sites.STATUS'],
  ]);
  const wanted = options.find((option) => option.textContent === label);
  if (wanted) await click(wanted);
}

/** Records what a mutation was sent, and answers with `result`. */
const spied = (query: MockedResponse['request']['query'], data: Record<string, unknown>) => {
  const sent: { value: unknown } = { value: null };
  const mock: MockedResponse = {
    request: { query, variables: () => true },
    result: (variables: unknown) => {
      sent.value = variables;
      return { data };
    },
  };
  return { sent, mock };
};
const refused = (query: MockedResponse['request']['query'], message: string): MockedResponse => ({
  request: { query, variables: () => true },
  result: { errors: [new GraphQLError(message)] },
});

beforeEach(() => {
  confirm.mockReset();
  vi.mocked(notifyError).mockClear();
  vi.mocked(notifySuccess).mockClear();
});

describe('tagStatus', () => {
  it('is not set without a measurement id, whatever the switch says', () => {
    expect(tagStatus(site({ measurement_id: null, enabled: true }))).toBe('NOT_SET');
    expect(tagStatus(site({ measurement_id: '', enabled: true }))).toBe('NOT_SET');
  });

  it('is live when on and off when a tag is on file but switched off', () => {
    expect(tagStatus(site({ enabled: true }))).toBe('LIVE');
    expect(tagStatus(site({ enabled: false }))).toBe('OFF');
  });
});

describe('GoogleAnalyticsTagsPage — the list', () => {
  it('names each website with its id and where its tag stands', async () => {
    await open([sitesMock()]);
    await listed();
    expect(rowWith('G-LIVE12345').textContent).toContain(TECH_COPY['tech.googleAnalytics.sites.MAIN']);
    expect(rowWith('G-LIVE12345').textContent).toContain(TECH_COPY['tech.googleAnalytics.status.LIVE']);
    expect(rowWith('G-OFF123456').textContent).toContain(TECH_COPY['tech.googleAnalytics.status.OFF']);
    expect(rowWith(TECH_COPY['tech.googleAnalytics.sites.ADS']).textContent).toContain(TECH_COPY['tech.googleAnalytics.status.NOT_SET']);
  });

  it('shows why it could not be read, and no table', async () => {
    await open([{ request: { query: GOOGLE_ANALYTICS_SITES }, result: { errors: [new GraphQLError('ga read failed')] } }]);
    await waitUntil(() => expect(byTestId('google-analytics-page').textContent).toContain('ga read failed'));
    expect(queryTestId('google-analytics-add')).toBeNull();
  });

  it('finds a website by its measurement id', async () => {
    await open([sitesMock()]);
    await listed();
    await typeInto(byTestId('table-search') as HTMLInputElement, 'OFF123');
    await waitUntil(() => expect(rows()).toHaveLength(1));
    expect(rows()[0].textContent).toContain('G-OFF123456');
  });

  it('finds a website with no tag by its name', async () => {
    await open([sitesMock()]);
    await listed();
    await typeInto(byTestId('table-search') as HTMLInputElement, 'ads.duncit.com');
    await waitUntil(() => expect(rows()).toHaveLength(1));
    expect(rows()[0].textContent).toContain(TECH_COPY['tech.googleAnalytics.status.NOT_SET']);
  });
});

describe('GoogleAnalyticsTagsPage — the way into the insights', () => {
  it('opens a website’s insights from its row', async () => {
    await open([sitesMock()]);
    await listed();
    await click(rowWith('G-OFF123456'));
    expect(byTestId('address').textContent).toBe('/google-analytics?site=PARTNERS');
  });

  it('opens them from the button too, named for a screen reader', async () => {
    await open([sitesMock()]);
    await listed();
    const button = byTestId('google-analytics-insights-main');
    expect(button.getAttribute('aria-label')).toBe(COPY['analytics.googleAnalytics.viewInsights']);
    await click(button);
    expect(byTestId('address').textContent).toBe('/google-analytics?site=MAIN');
  });

  it('stays on the list when Edit is pressed', async () => {
    await open([sitesMock()]);
    await listed();
    await click(byTestId('row-action-edit', rowWith('G-LIVE12345')));
    expect(byTestId('address').textContent).toBe('/google-analytics/tags');
    expect(queryTestId('google-analytics-dialog')).not.toBeNull();
  });
});

describe('GoogleAnalyticsTagsPage — adding and editing', () => {
  it('offers only websites with no tag, and saves the id upper-cased', async () => {
    const { sent, mock } = spied(SAVE_GOOGLE_ANALYTICS_SITE, { saveGoogleAnalyticsSite: site({ site: 'ADS' }) });
    const untagged: GoogleAnalyticsSite[] = [...SITES, site({ site: 'STATUS', measurement_id: null, enabled: false })];
    await open([sitesMock(untagged), mock]);
    await waitUntil(() => expect(rows()).toHaveLength(4));
    await click(byTestId('google-analytics-add'));
    expect(byTestId('google-analytics-dialog').textContent).toContain(TECH_COPY['tech.googleAnalytics.addTag']);

    await pickWebsite(TECH_COPY['tech.googleAnalytics.sites.STATUS']);
    await typeInto(idInput(), ' g-newtag123 ');
    await saveForm();

    await waitUntil(() => expect(notifySuccess).toHaveBeenCalledTimes(1));
    expect(sent.value).toEqual({ input: { site: 'STATUS', measurement_id: 'G-NEWTAG123', enabled: true } });
    await waitUntil(() => expect(queryTestId('google-analytics-dialog')).toBeNull());
  });

  it('refuses an id that is not a GA4 one, and sends nothing', async () => {
    const { sent, mock } = spied(SAVE_GOOGLE_ANALYTICS_SITE, { saveGoogleAnalyticsSite: site() });
    await open([sitesMock(), mock]);
    await listed();
    await click(byTestId('google-analytics-add'));
    await typeInto(idInput(), 'UA-12345-1');
    await saveForm();
    await waitUntil(() => expect(idInput().getAttribute('aria-invalid')).toBe('true'));
    expect(byTestId('google-analytics-site-form').textContent).toContain(TECH_COPY['tech.googleAnalytics.validation.measurementIdInvalid']);
    expect(sent.value).toBeNull();
  });

  it('cannot add once every website has a tag', async () => {
    await open([sitesMock(SITES.map((row) => ({ ...row, measurement_id: row.measurement_id ?? 'G-ALLSET1234' })))]);
    await listed();
    expect(byTestId('google-analytics-add').hasAttribute('disabled')).toBe(true);
  });

  it('edits a tag with its website locked, carries the switch, and keeps the form open when the save is refused', async () => {
    await open([sitesMock(), refused(SAVE_GOOGLE_ANALYTICS_SITE, 'Measurement id already used')]);
    await listed();
    await click(byTestId('row-action-edit', rowWith('G-OFF123456')));
    expect(byTestId('google-analytics-dialog').textContent).toContain(TECH_COPY['tech.googleAnalytics.editTag']);
    expect(idInput().value).toBe('G-OFF123456');
    expect(byTestId('google-analytics-dialog').querySelector('[role="combobox"]')?.getAttribute('aria-disabled')).toBe('true');
    const enabled = byTestId('google-analytics-site-form').querySelector<HTMLInputElement>('input[type="checkbox"]');
    expect(enabled?.checked).toBe(false);
    if (enabled) await click(enabled);

    await saveForm();
    await waitUntil(() => expect(queryTestId('google-analytics-site-error')?.textContent).toContain('Measurement id already used'));
    expect(enabled?.checked).toBe(true);
    expect(notifySuccess).not.toHaveBeenCalled();
  });
});

describe('GoogleAnalyticsTagsPage — removing', () => {
  it('removes a tag once confirmed, naming the id and the website', async () => {
    confirm.mockResolvedValue(true);
    const { sent, mock } = spied(DELETE_GOOGLE_ANALYTICS_SITE, { deleteGoogleAnalyticsSite: true });
    await open([sitesMock(), mock]);
    await listed();
    await click(byTestId('row-action-delete', rowWith('G-LIVE12345')));
    await waitUntil(() => expect(notifySuccess).toHaveBeenCalledTimes(1));
    expect(sent.value).toEqual({ site: 'MAIN' });
    const [asked] = confirm.mock.calls[0];
    expect(asked.destructive).toBe(true);
    expect(asked.message).toContain('G-LIVE12345');
    expect(asked.message).toContain(TECH_COPY['tech.googleAnalytics.sites.MAIN']);
  });

  it('leaves the tag alone when that is declined', async () => {
    confirm.mockResolvedValue(false);
    const { sent, mock } = spied(DELETE_GOOGLE_ANALYTICS_SITE, { deleteGoogleAnalyticsSite: true });
    await open([sitesMock(), mock]);
    await listed();
    await click(byTestId('row-action-delete', rowWith('G-LIVE12345')));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(sent.value).toBeNull();
  });

  it('cannot remove a tag a website does not have', async () => {
    await open([sitesMock()]);
    await listed();
    const ads = rowWith(TECH_COPY['tech.googleAnalytics.sites.ADS']);
    expect(byTestId('row-action-delete', ads).hasAttribute('disabled')).toBe(true);
  });

  it('says why a removal failed', async () => {
    confirm.mockResolvedValue(true);
    await open([sitesMock(), refused(DELETE_GOOGLE_ANALYTICS_SITE, 'cannot delete')]);
    await listed();
    await click(byTestId('row-action-delete', rowWith('G-LIVE12345')));
    await waitUntil(() => expect(notifyError).toHaveBeenCalledWith('cannot delete'));
  });
});
