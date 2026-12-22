jest.mock('../../appStoreConnect.gateway', () => ({ asc: { get: jest.fn() } }));
jest.mock('../../ascListing.gateway', () => ({ openAppStoreVersion: jest.fn() }));

import { asc } from '../../appStoreConnect.gateway';
import { openAppStoreVersion } from '../../ascListing.gateway';
import { readAgeRating, readAttachedBuild, readBuildIcon } from '../../ascReadiness.gateway';

const get = asc.get as jest.Mock;

beforeEach(() => jest.resetAllMocks());

describe('readAgeRating', () => {
  const declaration = (attributes: Record<string, unknown>) => {
    get.mockResolvedValueOnce({ data: [{ id: 'info-1' }] }).mockResolvedValueOnce({ data: { attributes } });
  };

  it('is SET when any question has an answer', async () => {
    declaration({ gambling: false, violenceCartoonOrFantasy: null });
    await expect(readAgeRating('t', 'app-1')).resolves.toBe('SET');
    expect(get).toHaveBeenNthCalledWith(1, 't', '/apps/app-1/appInfos?limit=10');
    expect(get).toHaveBeenNthCalledWith(2, 't', '/appInfos/info-1/ageRatingDeclaration');
  });

  it('is UNSET when every question is null', async () => {
    declaration({ gambling: null, violenceCartoonOrFantasy: null, kidsAgeBand: undefined });
    await expect(readAgeRating('t', 'app-1')).resolves.toBe('UNSET');
  });

  it('is UNKNOWN when Apple returns no app info or no questions to judge by', async () => {
    get.mockResolvedValueOnce({ data: [] });
    await expect(readAgeRating('t', 'app-1')).resolves.toBe('UNKNOWN');
    get.mockResolvedValueOnce({ data: 'nope' });
    await expect(readAgeRating('t', 'app-1')).resolves.toBe('UNKNOWN');
    declaration({});
    await expect(readAgeRating('t', 'app-1')).resolves.toBe('UNKNOWN');
    get.mockResolvedValueOnce({ data: [{ id: 'info-1' }] }).mockResolvedValueOnce({});
    await expect(readAgeRating('t', 'app-1')).resolves.toBe('UNKNOWN');
  });

  it('lets a failed read through for the caller to turn into a warning', async () => {
    get.mockRejectedValue(new Error('HTTP 500'));
    await expect(readAgeRating('t', 'app-1')).rejects.toThrow('HTTP 500');
  });
});

describe('readAttachedBuild', () => {
  it('says whether the open version carries a build, or that there is no open version', async () => {
    (openAppStoreVersion as jest.Mock).mockResolvedValue({ id: 'v1', first: false });
    get.mockResolvedValueOnce({ data: { id: 'b1' } });
    await expect(readAttachedBuild('t', 'app-1')).resolves.toBe('ATTACHED');
    expect(get).toHaveBeenCalledWith('t', '/appStoreVersions/v1/build');
    get.mockResolvedValueOnce({ data: null });
    await expect(readAttachedBuild('t', 'app-1')).resolves.toBe('NO_BUILD');
    (openAppStoreVersion as jest.Mock).mockResolvedValue(null);
    await expect(readAttachedBuild('t', 'app-1')).resolves.toBe('NO_VERSION');
  });
});

describe('readBuildIcon', () => {
  it('reads the icon token of the newest upload of the version', async () => {
    get.mockResolvedValueOnce({ data: [{ attributes: { iconAssetToken: { templateUrl: 'x' } } }] });
    await expect(readBuildIcon('t', 'app-1', '1.88.44')).resolves.toBe('YES');
    const path = String(get.mock.calls[0][1]);
    expect(path).toContain('filter%5Bapp%5D=app-1');
    expect(path).toContain('filter%5BpreReleaseVersion.version%5D=1.88.44');
    expect(path).toContain('sort=-uploadedDate');
  });

  it('is NO for a build without one, and NO_BUILD when Apple holds none', async () => {
    get.mockResolvedValueOnce({ data: [{ attributes: {} }] });
    await expect(readBuildIcon('t', 'app-1', '1.88.44')).resolves.toBe('NO');
    get.mockResolvedValueOnce({ data: [{}] });
    await expect(readBuildIcon('t', 'app-1', '1.88.44')).resolves.toBe('NO');
    get.mockResolvedValueOnce({ data: [] });
    await expect(readBuildIcon('t', 'app-1', '1.88.44')).resolves.toBe('NO_BUILD');
  });
});
