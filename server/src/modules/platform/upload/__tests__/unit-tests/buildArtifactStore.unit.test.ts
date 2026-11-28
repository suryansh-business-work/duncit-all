import path from 'node:path';
import { artifactPath, artifactUrl, artifactsRoot, newArtifactDestination, servedFileUrl } from '../../buildArtifactStore';

jest.mock('@config/url-configs', () => ({ getUrlConfigs: async () => ({ serverUrl: 'https://server.duncit.com/' }) }));

describe('the served artifacts directory', () => {
  it('is one absolute folder that every artifact path resolves inside', () => {
    const root = artifactsRoot();
    expect(path.isAbsolute(root)).toBe(true);
    expect(artifactPath('app.apk')).toBe(path.join(root, 'app.apk'));
    expect(artifactPath('../escape.apk')).toBeNull();
    expect(newArtifactDestination('../../app release.apk').path.startsWith(root + path.sep)).toBe(true);
  });

  it('links a file in a sub-folder under the same prefix, each part encoded', async () => {
    await expect(servedFileUrl('reel-exports', 'a b#1.mp4')).resolves.toBe('https://server.duncit.com/app-builds/reel-exports/a%20b%231.mp4');
    await expect(artifactUrl('app.apk')).resolves.toBe('https://server.duncit.com/app-builds/app.apk');
  });
});
