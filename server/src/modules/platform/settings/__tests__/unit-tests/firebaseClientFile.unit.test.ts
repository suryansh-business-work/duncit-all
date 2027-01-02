import { publicGoogleServicesJson } from '../../firebaseClientFile';

const file = {
  project_info: { project_number: '1234', project_id: 'duncit-app' },
  client: [{ client_info: { android_client_info: { package_name: 'com.duncit.mobile' } } }],
  configuration_version: '1',
};

describe('publicGoogleServicesJson', () => {
  it('serves the client values and nothing else the file carries', () => {
    const out = publicGoogleServicesJson(JSON.stringify({ ...file, private_key: 'secret' }));
    expect(JSON.parse(out)).toEqual(file);
    expect(out).not.toContain('secret');
  });

  it('is blank for a service account key pasted into the wrong box', () => {
    expect(publicGoogleServicesJson(JSON.stringify({ private_key: 'secret', client_email: 'a@b.test' }))).toBe('');
  });

  it('is blank for nothing, broken text, a bare null and a file with no app list', () => {
    expect(publicGoogleServicesJson('')).toBe('');
    expect(publicGoogleServicesJson('{not json')).toBe('');
    expect(publicGoogleServicesJson('null')).toBe('');
    expect(publicGoogleServicesJson(JSON.stringify({ project_info: {} }))).toBe('');
  });
});
