jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));
jest.mock('@utils/googleServiceAccount', () => ({ parseServiceAccount: jest.fn(), serviceAccountToken: jest.fn() }));

import { outboundFetch } from '@utils/outboundFetch';
import { parseServiceAccount, serviceAccountToken } from '@utils/googleServiceAccount';
import { activeUsersNow, GA_SCOPE, listWebStreams, probeGoogleAnalytics, runReports } from '../../googleAnalytics.gateway';

const fetchMock = outboundFetch as jest.Mock;

type Answer = { status?: number; body?: unknown; notJson?: boolean };

/** Answers each call by the first route its URL contains. */
function answer(routes: Record<string, Answer | Answer[]>) {
  const queues = new Map(Object.entries(routes).map(([route, value]) => [route, Array.isArray(value) ? [...value] : value]));
  fetchMock.mockImplementation(async (_service: string, url: string) => {
    const route = [...queues.keys()].find((each) => url.includes(each));
    if (!route) throw new Error(`unexpected call: ${url}`);
    const queued = queues.get(route);
    const next = (Array.isArray(queued) ? queued.shift() : queued) ?? {};
    const status = next.status ?? 200;
    return {
      ok: status < 400,
      status,
      json: async () => {
        if (next.notJson) throw new SyntaxError('html');
        return next.body ?? {};
      },
    };
  });
}

const urls = () => fetchMock.mock.calls.map((call) => String(call[1]));
const bodyOf = (index: number) => JSON.parse(String(fetchMock.mock.calls[index][2].body));

const web = (measurementId: string) => ({ webStreamData: { measurementId } });

describe('listWebStreams', () => {
  it('joins every website stream of every property the account can read, across pages', async () => {
    answer({
      'accountSummaries?pageSize=200&pageToken=next': { body: { accountSummaries: [{ propertySummaries: [{ property: 'properties/3' }] }] } },
      accountSummaries: {
        body: {
          accountSummaries: [
            { propertySummaries: [{ property: 'properties/1', displayName: 'duncit.com' }, { property: 'properties/2', displayName: 'Apps' }] },
            {},
          ],
          nextPageToken: 'next',
        },
      },
      'properties/1/dataStreams': { body: { dataStreams: [web('G-MAIN123456'), web('G-ADS1234567')] } },
      // An app stream has no measurement id, so no website loads it.
      'properties/2/dataStreams': { body: { dataStreams: [{ androidAppStreamData: {} }] } },
      'properties/3/dataStreams': { body: { dataStreams: [web('G-ECOMM12345')] } },
    });
    await expect(listWebStreams('tok')).resolves.toEqual([
      { property: 'properties/1', propertyName: 'duncit.com', measurementId: 'G-MAIN123456' },
      { property: 'properties/1', propertyName: 'duncit.com', measurementId: 'G-ADS1234567' },
      { property: 'properties/3', propertyName: 'properties/3', measurementId: 'G-ECOMM12345' },
    ]);
    expect(fetchMock.mock.calls[0][2]).toMatchObject({ method: 'GET', headers: { Authorization: 'Bearer tok' } });
  });

  it('never builds a call from a property name that is not one', async () => {
    answer({ accountSummaries: { body: { accountSummaries: [{ propertySummaries: [{ property: 'properties/../evil' }, {}] }] } } });
    await expect(listWebStreams('tok')).resolves.toEqual([]);
    expect(urls()).toHaveLength(1);
  });

  it('is empty for an account nothing was shared with', async () => {
    answer({ accountSummaries: {} });
    await expect(listWebStreams('tok')).resolves.toEqual([]);
  });
});

describe('runReports', () => {
  const ranges = [{ name: 'current', from: '2026-11-01', to: '2026-11-30' }];
  const report = (metric: string) => ({ ranges, metrics: [metric] });

  it('asks for what each report names, and reads its rows as text keys and numbers', async () => {
    answer({
      batchRunReports: {
        body: {
          reports: [
            { rows: [{ dimensionValues: [{ value: '/pods' }], metricValues: [{ value: '12' }, { value: 'not a number' }] }] },
            {},
          ],
        },
      },
    });
    const rows = await runReports('tok', 'properties/1', [
      { ranges, dimensions: ['pagePath'], metrics: ['screenPageViews', 'activeUsers'], orderBy: 'screenPageViews', limit: 10 },
      report('sessions'),
    ]);
    expect(rows).toEqual([[{ keys: ['/pods'], values: [12, 0] }], []]);
    expect(urls()[0]).toBe('https://analyticsdata.googleapis.com/v1beta/properties/1:batchRunReports');
    expect(bodyOf(0).requests).toEqual([
      {
        dateRanges: [{ startDate: '2026-11-01', endDate: '2026-11-30', name: 'current' }],
        dimensions: [{ name: 'pagePath' }],
        metrics: [{ name: 'screenPageViews' }, { name: 'activeUsers' }],
        orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
        limit: 10,
      },
      { dateRanges: [{ startDate: '2026-11-01', endDate: '2026-11-30', name: 'current' }], dimensions: [], metrics: [{ name: 'sessions' }] },
    ]);
  });

  it('splits more than five reports into batches and keeps their order', async () => {
    const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    const reply = (from: number, to: number) => ({
      body: { reports: names.slice(from, to).map((name) => ({ rows: [{ dimensionValues: [{ value: name }], metricValues: [{ value: '1' }] }] })) },
    });
    answer({ batchRunReports: [reply(0, 5), reply(5, 7)] });
    const rows = await runReports('tok', 'properties/1', names.map(report));
    expect(rows.map((each) => each[0].keys[0])).toEqual(names);
    expect(bodyOf(0).requests).toHaveLength(5);
    expect(bodyOf(1).requests).toHaveLength(2);
  });

  it('reads a row with nothing in it, and an answer with fewer reports than asked', async () => {
    answer({ batchRunReports: { body: { reports: [{ rows: [{}, { dimensionValues: [{}], metricValues: [{}] }] }] } } });
    await expect(runReports('tok', 'properties/1', [report('a'), report('b')])).resolves.toEqual([
      [{ keys: [], values: [] }, { keys: [''], values: [0] }],
      [],
    ]);
  });

  it('repeats why Google refused, with its status and nothing we sent', async () => {
    answer({ batchRunReports: { status: 403, body: { error: { message: 'Google Analytics Data API has not been used in project 1' } } } });
    await expect(runReports('secret-token', 'properties/1', [report('a')])).rejects.toMatchObject({
      message: 'Google Analytics refused the request (HTTP 403): Google Analytics Data API has not been used in project 1',
      extensions: { code: 'BAD_GATEWAY', status: 403 },
    });
  });

  it('says so when Google gave no reason', async () => {
    answer({ batchRunReports: { status: 502, notJson: true } });
    await expect(runReports('tok', 'properties/1', [report('a')])).rejects.toThrow('Google Analytics refused the request (HTTP 502): no reason given');
  });
});

describe('activeUsersNow', () => {
  it('is the realtime count, and zero when nobody is there', async () => {
    answer({ runRealtimeReport: [{ body: { rows: [{ metricValues: [{ value: '7' }] }] } }, { body: {} }] });
    await expect(activeUsersNow('tok', 'properties/1')).resolves.toBe(7);
    await expect(activeUsersNow('tok', 'properties/1')).resolves.toBe(0);
    expect(bodyOf(0)).toEqual({ metrics: [{ name: 'activeUsers' }] });
  });
});

describe('probeGoogleAnalytics', () => {
  beforeEach(() => {
    (parseServiceAccount as jest.Mock).mockReturnValue({ client_email: 'ga@x.test', private_key: 'k' });
    (serviceAccountToken as jest.Mock).mockResolvedValue('tok');
  });

  it('signs in read-only, lists the websites and reads one number of the first', async () => {
    answer({
      accountSummaries: { body: { accountSummaries: [{ propertySummaries: [{ property: 'properties/1', displayName: 'duncit.com' }] }] } },
      dataStreams: { body: { dataStreams: [web('G-MAIN123456')] } },
      'properties/1:runRealtimeReport': { body: {} },
    });
    await expect(probeGoogleAnalytics('{}')).resolves.toEqual({
      email: 'ga@x.test',
      streams: [{ property: 'properties/1', propertyName: 'duncit.com', measurementId: 'G-MAIN123456' }],
    });
    expect(serviceAccountToken).toHaveBeenCalledWith({ client_email: 'ga@x.test', private_key: 'k' }, GA_SCOPE);
    expect(urls().some((url) => url.endsWith(':runRealtimeReport'))).toBe(true);
  });

  it('reads no number when there is no website to ask', async () => {
    answer({ accountSummaries: {} });
    await expect(probeGoogleAnalytics('{}')).resolves.toEqual({ email: 'ga@x.test', streams: [] });
    expect(urls()).toHaveLength(1);
  });

  it('fails when the key reads the list but the reports are refused', async () => {
    answer({
      accountSummaries: { body: { accountSummaries: [{ propertySummaries: [{ property: 'properties/1' }] }] } },
      dataStreams: { body: { dataStreams: [web('G-MAIN123456')] } },
      runRealtimeReport: { status: 403, body: { error: { message: 'Data API disabled' } } },
    });
    await expect(probeGoogleAnalytics('{}')).rejects.toThrow('Data API disabled');
  });
});
