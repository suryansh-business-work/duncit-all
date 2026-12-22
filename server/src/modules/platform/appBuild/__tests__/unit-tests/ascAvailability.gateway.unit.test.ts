import { applyAppAvailability, INDIA_TERRITORY, matchesTarget, readAppAvailability, type AppAvailability } from '../../ascAvailability.gateway';
import { asc, AscError } from '../../appStoreConnect.gateway';

jest.mock('../../appStoreConnect.gateway', () => ({
  ...jest.requireActual('../../appStoreConnect.gateway'),
  asc: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn(), document: jest.fn() },
}));

const get = asc.get as jest.Mock;
const patch = asc.patch as jest.Mock;
const document = asc.document as jest.Mock;

const territory = (id: string, code: string, available: boolean) => ({ id, attributes: { available }, relationships: { territory: { data: { id: code } } } });
const availability = (rows: [string, string, boolean][]): AppAvailability => ({
  id: 'av1',
  territories: rows.map(([id, code, available]) => ({ id, territory: code, available })),
});

beforeEach(() => jest.resetAllMocks());

describe('readAppAvailability', () => {
  it('reads the record and each territory with whether it is on sale', async () => {
    get.mockResolvedValueOnce({ data: { id: 'av1' } });
    get.mockResolvedValueOnce({ data: [territory('t1', 'IND', true), territory('t2', 'USA', false), { id: 't3' }, {}] });
    await expect(readAppAvailability('t', 'app1')).resolves.toEqual({
      id: 'av1',
      territories: [
        { id: 't1', territory: 'IND', available: true },
        { id: 't2', territory: 'USA', available: false },
        { id: 't3', territory: '', available: false },
        { id: '', territory: '', available: false },
      ],
    });
    expect(get.mock.calls[0][1]).toBe('/apps/app1/appAvailabilityV2');
    expect(get.mock.calls[1][1]).toBe('/v2/appAvailabilities/av1/territoryAvailabilities?include=territory&limit=200');
  });

  it('answers empty for an app Apple has no availability for (404 or an empty record), and does not hide other failures', async () => {
    get.mockRejectedValueOnce(new AscError(404, 'none'));
    await expect(readAppAvailability('t', 'app1')).resolves.toEqual({ id: '', territories: [] });
    get.mockResolvedValueOnce({ data: null });
    await expect(readAppAvailability('t', 'app1')).resolves.toEqual({ id: '', territories: [] });
    get.mockRejectedValueOnce(new AscError(500, 'down'));
    await expect(readAppAvailability('t', 'app1')).rejects.toMatchObject({ status: 500 });
    get.mockRejectedValueOnce(new Error('network'));
    await expect(readAppAvailability('t', 'app1')).rejects.toThrow('network');
    get.mockResolvedValueOnce({ data: { id: 'av1' } });
    get.mockResolvedValueOnce({ data: undefined });
    await expect(readAppAvailability('t', 'app1')).resolves.toEqual({ id: 'av1', territories: [] });
  });
});

describe('matchesTarget', () => {
  it('knows India only from Global, and that an app with no record matches neither', () => {
    const indiaOnly = availability([['1', 'IND', true], ['2', 'USA', false]]);
    const everywhere = availability([['1', 'IND', true], ['2', 'USA', true]]);
    expect(matchesTarget(indiaOnly, 'INDIA')).toBe(true);
    expect(matchesTarget(indiaOnly, 'GLOBAL')).toBe(false);
    expect(matchesTarget(everywhere, 'GLOBAL')).toBe(true);
    expect(matchesTarget(everywhere, 'INDIA')).toBe(false);
    expect(matchesTarget(availability([['1', 'USA', true]]), 'INDIA')).toBe(false);
    expect(matchesTarget({ id: '', territories: [] }, 'INDIA')).toBe(false);
    expect(INDIA_TERRITORY).toBe('IND');
  });
});

describe('applyAppAvailability', () => {
  const readsBack = (rows: ReturnType<typeof territory>[]) => {
    get.mockResolvedValueOnce({ data: { id: 'av1' } });
    get.mockResolvedValueOnce({ data: rows });
  };

  it('writes nothing when Apple already has it', async () => {
    readsBack([territory('t1', 'IND', true), territory('t2', 'USA', false)]);
    await expect(applyAppAvailability('t', 'app1', 'INDIA')).resolves.toEqual({ changed: 0, already: true });
    expect(patch).not.toHaveBeenCalled();
    expect(document).not.toHaveBeenCalled();
  });

  it('turns off every country but India, flipping only the territories that differ', async () => {
    readsBack([territory('t1', 'IND', true), territory('t2', 'USA', true), territory('t3', 'FRA', false), territory('t4', 'GBR', true)]);
    await expect(applyAppAvailability('t', 'app1', 'INDIA')).resolves.toEqual({ changed: 2, already: false });
    expect(patch).toHaveBeenCalledTimes(2);
    expect(patch).toHaveBeenCalledWith('t', '/territoryAvailabilities/t2', { type: 'territoryAvailabilities', id: 't2', attributes: { available: false } });
    expect(patch).toHaveBeenCalledWith('t', '/territoryAvailabilities/t4', { type: 'territoryAvailabilities', id: 't4', attributes: { available: false } });
  });

  it('turns every country on for Global, and writes in batches of ten', async () => {
    const rows = Array.from({ length: 25 }, (_, i) => territory(`t${i}`, `C${i}`, false));
    readsBack(rows);
    await expect(applyAppAvailability('t', 'app1', 'GLOBAL')).resolves.toEqual({ changed: 25, already: false });
    expect(patch).toHaveBeenCalledTimes(25);
    expect(patch).toHaveBeenCalledWith('t', '/territoryAvailabilities/t7', { type: 'territoryAvailabilities', id: 't7', attributes: { available: true } });
  });

  it('lets Apple’s refusal reach the caller', async () => {
    readsBack([territory('t1', 'USA', true)]);
    patch.mockRejectedValue(new AscError(409, 'cannot change'));
    await expect(applyAppAvailability('t', 'app1', 'INDIA')).rejects.toMatchObject({ status: 409 });
  });

  it('creates India-only availability for an app that has none, in one document', async () => {
    get.mockRejectedValueOnce(new AscError(404, 'none'));
    await expect(applyAppAvailability('t', 'app1', 'INDIA')).resolves.toEqual({ changed: 1, already: false });
    expect(get).toHaveBeenCalledTimes(1);
    expect(document).toHaveBeenCalledWith('t', '/v2/appAvailabilities', {
      data: {
        type: 'appAvailabilities',
        attributes: { availableInNewTerritories: false },
        relationships: {
          app: { data: { type: 'apps', id: 'app1' } },
          territoryAvailabilities: { data: [{ type: 'territoryAvailabilities', id: '${ind}' }] },
        },
      },
      included: [
        { type: 'territoryAvailabilities', id: '${ind}', attributes: { available: true }, relationships: { territory: { data: { type: 'territories', id: 'IND' } } } },
      ],
    });
  });

  it('creates Global availability from every territory Apple lists, and sells in new ones too', async () => {
    get.mockRejectedValueOnce(new AscError(404, 'none'));
    get.mockResolvedValueOnce({ data: [{ id: 'IND' }, { id: 'USA' }, {}] });
    await expect(applyAppAvailability('t', 'app1', 'GLOBAL')).resolves.toEqual({ changed: 2, already: false });
    expect(get.mock.calls[1][1]).toBe('/territories?limit=200');
    const body = document.mock.calls[0][2];
    expect(body.data.attributes).toEqual({ availableInNewTerritories: true });
    expect(body.included.map((i: { id: string }) => i.id)).toEqual(['${ind}', '${usa}']);
    expect(body.data.relationships.territoryAvailabilities.data).toHaveLength(2);
  });

  it('creates Global availability from an empty territory list without throwing', async () => {
    get.mockRejectedValueOnce(new AscError(404, 'none'));
    get.mockResolvedValueOnce({});
    await expect(applyAppAvailability('t', 'app1', 'GLOBAL')).resolves.toEqual({ changed: 0, already: false });
  });
});
