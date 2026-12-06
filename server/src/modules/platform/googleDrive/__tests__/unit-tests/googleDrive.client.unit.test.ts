import { driveAccessAdvice, driveIdentity, driveToken } from '@modules/ai/reel/reel.drive';
import {
  DRIVE_MANAGE_SCOPE,
  badInput,
  driveDelete,
  driveError,
  driveRequest,
  parseDriveItemId,
} from '../../googleDrive.client';

jest.mock('@modules/ai/reel/reel.drive', () => ({
  ...jest.requireActual('@modules/ai/reel/reel.drive'),
  driveToken: jest.fn(),
  driveIdentity: jest.fn(),
  driveAccessAdvice: jest.fn(),
}));

const mockToken = driveToken as jest.Mock;
const mockIdentity = driveIdentity as jest.Mock;
const mockAdvice = driveAccessAdvice as jest.Mock;
const ACCOUNT = 'duncit@duncit-drive.iam.gserviceaccount.com';
const ADVICE = `Share it, or the folder it is in, with ${ACCOUNT} (Viewer to read and download, Editor to rename, move, share or trash).`;

let fetchMock: jest.SpyInstance;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const googleError = (status: number, message: string, reason?: string) =>
  json({ error: { message, errors: reason ? [{ reason }] : [] } }, status);

const call = (index = 0) => {
  const [url, init] = fetchMock.mock.calls[index] as [string, RequestInit];
  return { url: new URL(url), init };
};

beforeEach(() => {
  mockToken.mockResolvedValue('manage-token');
  mockIdentity.mockResolvedValue({ source: 'SERVICE_ACCOUNT', email: ACCOUNT });
  mockAdvice.mockResolvedValue(ADVICE);
  fetchMock = jest.spyOn(globalThis, 'fetch');
});

afterEach(() => jest.restoreAllMocks());

describe('driveRequest', () => {
  it('signs in with the full Drive scope and reads JSON, with Shared Drive support on', async () => {
    fetchMock.mockResolvedValue(json({ id: 'f1' }));
    await expect(driveRequest('/files/f1', { query: { fields: 'id' }, what: 'that file' })).resolves.toEqual({ id: 'f1' });
    expect(mockToken).toHaveBeenCalledWith(DRIVE_MANAGE_SCOPE);
    const { url, init } = call();
    expect(url.origin + url.pathname).toBe('https://www.googleapis.com/drive/v3/files/f1');
    expect(url.searchParams.get('fields')).toBe('id');
    expect(url.searchParams.get('supportsAllDrives')).toBe('true');
    expect(init.method).toBe('GET');
    expect(init.body).toBeUndefined();
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer manage-token');
    expect((init.headers as Record<string, string>)['Content-Type']).toBeUndefined();
  });

  it('sends a body as JSON with the method asked for', async () => {
    fetchMock.mockResolvedValue(json({ id: 'f1', name: 'New' }));
    await driveRequest('/files/f1', { method: 'PATCH', body: { name: 'New' }, what: 'that file' });
    const { init } = call();
    expect(init.method).toBe('PATCH');
    expect(init.body).toBe('{"name":"New"}');
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
  });

  it('leaves the Shared Drive flag off where Google does not take it', async () => {
    fetchMock.mockResolvedValue(json({ drives: [] }));
    await driveRequest('/drives', { what: 'the Shared Drives list', allDrives: false });
    expect(call().url.searchParams.has('supportsAllDrives')).toBe(false);
  });

  it.each([403, 404])('gives the advice for a change, for whichever identity Drive is reached as, on HTTP %i', async (status) => {
    fetchMock.mockResolvedValueOnce(googleError(status, 'File not found: f1.'));
    await expect(driveRequest('/files/f1', { what: 'that file' })).rejects.toMatchObject({
      message: `Google Drive cannot do that with that file. ${ADVICE} Google said: File not found: f1.`,
      extensions: { code: 'DRIVE_ERROR' },
    });
    expect(mockAdvice).toHaveBeenCalledWith('edit');
  });

  it('says Editor is what a change needs, with Google’s own reason', async () => {
    fetchMock.mockResolvedValueOnce(googleError(403, 'Insufficient permissions'));
    await expect(driveRequest('/files/f1', { what: 'that file' })).rejects.toThrow(
      /Editor to rename, move, share or trash\)\. Google said: Insufficient permissions/
    );
  });

  it('explains that the service account owns no storage outside a Shared Drive', async () => {
    fetchMock.mockResolvedValue(googleError(403, 'Service Accounts do not have storage quota.', 'storageQuotaExceeded'));
    await expect(driveRequest('/files/f1/copy', { method: 'POST', what: 'that file' })).rejects.toThrow(
      /A service account owns no storage outside a Shared Drive\..*Google said: Service Accounts do not have storage quota\./
    );
    expect(mockAdvice).not.toHaveBeenCalled();
  });

  it('says the connected person’s storage is full when Drive is reached as them', async () => {
    mockIdentity.mockResolvedValue({ source: 'OAUTH', email: 'admin@duncit.test' });
    fetchMock.mockResolvedValue(googleError(403, 'The user has exceeded their Drive storage quota', 'storageQuotaExceeded'));
    await expect(driveRequest('/files', { method: 'POST', what: 'that folder' })).rejects.toThrow(
      'Google Drive has no room for a new file. The Google Drive storage of admin@duncit.test is full. Free some space or put the file in a Shared Drive. Google said: The user has exceeded their Drive storage quota'
    );
  });

  it('passes any other refusal on with its status and Google’s reason', async () => {
    fetchMock.mockResolvedValue(googleError(400, 'Invalid query'));
    await expect(driveRequest('/files', { what: 'that search' })).rejects.toThrow(
      'Google Drive refused the request (HTTP 400): Invalid query'
    );
  });

  it('says no reason was given when the refusal is not JSON', async () => {
    fetchMock.mockResolvedValue(new Response('<html>oops</html>', { status: 500 }));
    await expect(driveRequest('/files', { what: 'that search' })).rejects.toThrow('(HTTP 500): no reason given');
  });
});

describe('driveDelete', () => {
  it('deletes and answers nothing', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(driveDelete('/files/f1/permissions/p1', 'that file')).resolves.toBeUndefined();
    expect(call().init.method).toBe('DELETE');
  });

  it('refuses the way every other call does', async () => {
    fetchMock.mockResolvedValue(googleError(404, 'Permission not found'));
    await expect(driveDelete('/files/f1/permissions/p1', 'that file')).rejects.toMatchObject({
      extensions: { code: 'DRIVE_ERROR' },
    });
  });
});

describe('parseDriveItemId', () => {
  const ID = '1AbCdEfGhIjKlMnOp';

  it.each([
    [ID, ID],
    [`  ${ID}  `, ID],
    [`https://drive.google.com/drive/folders/${ID}?usp=sharing`, ID],
    [`https://drive.google.com/open?id=${ID}`, ID],
    [`https://drive.google.com/file/d/${ID}/view`, ID],
    [`https://docs.google.com/document/d/${ID}/edit`, ID],
    [`https://docs.google.com/spreadsheets/d/${ID}/edit#gid=0`, ID],
  ])('reads %s', (input, id) => {
    expect(parseDriveItemId(input)).toBe(id);
  });

  it.each([
    ['', 'empty'],
    ['not a link', 'free text'],
    [`https://example.com/file/d/${ID}/view`, 'another site'],
    ['https://drive.google.com/drive/my-drive', 'a Drive page with no id'],
    ['https://docs.google.com/document/d/short/edit', 'an id too short to be one'],
  ])('refuses %s (%s)', (input) => {
    expect(parseDriveItemId(input)).toBeNull();
  });
});

describe('errors', () => {
  it('carry the codes clients branch on', () => {
    expect(driveError('x').extensions.code).toBe('DRIVE_ERROR');
    expect(badInput('x').extensions.code).toBe('BAD_USER_INPUT');
  });
});
