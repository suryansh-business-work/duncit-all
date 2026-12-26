/** A group's picture is read back after a write: what counts as changed, not changed, and not provable. */
jest.mock('@observability/log', () => ({ logs: { server: { error: jest.fn(), warn: jest.fn(), info: jest.fn() } } }));

import { logs } from '@observability/log';
import { setVerifiedGroupPicture, waPictureTimings } from '../../whatsapp.groups.picture';
import type { WaClient } from '../../whatsapp.client';

const JID = '120363000000000011@g.us';
const NEW_URL = 'https://media.example.test/new.jpg';
const at = (file: string, signature = 'a') => `https://pps.example.test/v/t61/${file}.jpg?oh=${signature}&oe=1`;
const warn = logs.server.warn as jest.Mock;
const gapMs = waPictureTimings.readGapMs;

const profilePicture = jest.fn();
const setGroupPicture = jest.fn();
const client = { profilePicture, setGroupPicture } as unknown as WaClient;
const set = () => setVerifiedGroupPicture(client, 's1', JID, NEW_URL);

beforeEach(() => {
  waPictureTimings.readGapMs = 0;
  profilePicture.mockReset();
  setGroupPicture.mockReset().mockResolvedValue({});
});
afterAll(() => {
  waPictureTimings.readGapMs = gapMs;
});

describe('a picture that changed', () => {
  it('is confirmed by another file at the picture address', async () => {
    profilePicture.mockResolvedValueOnce(at('1_n')).mockResolvedValueOnce(at('2_n'));

    await expect(set()).resolves.toBe(true);

    expect(setGroupPicture).toHaveBeenCalledWith('s1', JID, NEW_URL);
    expect(profilePicture.mock.calls).toEqual([['s1', JID], ['s1', JID]]);
  });

  it('is waited for when WhatsApp shows the old one at first', async () => {
    profilePicture.mockResolvedValueOnce(at('1_n')).mockResolvedValueOnce(at('1_n')).mockResolvedValueOnce(at('2_n'));

    await expect(set()).resolves.toBe(true);
    expect(profilePicture).toHaveBeenCalledTimes(3);
  });

  it('is confirmed on a group that had no picture', async () => {
    profilePicture.mockResolvedValueOnce(null).mockResolvedValueOnce(at('2_n'));

    await expect(set()).resolves.toBe(true);
  });
});

describe('a picture that did not change', () => {
  it('fails, though the signature on the address differs on every read', async () => {
    profilePicture
      .mockResolvedValueOnce(at('1_n', 'a'))
      .mockResolvedValueOnce(at('1_n', 'b'))
      .mockResolvedValueOnce(at('1_n', 'c'))
      .mockResolvedValueOnce(at('1_n', 'd'));

    await expect(set()).rejects.toMatchObject({
      message: expect.stringContaining('the group still shows the previous one'),
      extensions: { code: 'BAD_GATEWAY', reason: 'PICTURE_NOT_CHANGED' },
    });
    expect(profilePicture).toHaveBeenCalledTimes(1 + waPictureTimings.reads);
  });

  it('fails when the old one was seen and the later reads fail', async () => {
    profilePicture.mockResolvedValueOnce(at('1_n')).mockResolvedValueOnce(at('1_n')).mockRejectedValue(new Error('429'));

    await expect(set()).rejects.toMatchObject({ extensions: { reason: 'PICTURE_NOT_CHANGED' } });
  });
});

describe('a picture that cannot be read back', () => {
  it('is left unconfirmed, without waiting, when it could not be read before the write', async () => {
    const failure = new Error('OpenWA GET failed (409)');
    profilePicture.mockRejectedValue(failure);

    await expect(set()).resolves.toBe(false);

    expect(setGroupPicture).toHaveBeenCalledTimes(1);
    expect(profilePicture).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith('crm.whatsapp', 'readGroupPicture', { error: failure });
  });

  it('is left unconfirmed when every read after the write fails', async () => {
    profilePicture.mockResolvedValueOnce(at('1_n')).mockRejectedValue(new Error('timeout'));

    await expect(set()).resolves.toBe(false);
    expect(profilePicture).toHaveBeenCalledTimes(1 + waPictureTimings.reads);
  });

  it('is left unconfirmed when the gateway names no picture before or after', async () => {
    profilePicture.mockResolvedValue(null);

    await expect(set()).resolves.toBe(false);
  });

  it('is left unconfirmed when the answer is no address', async () => {
    profilePicture.mockResolvedValue('not an address');

    await expect(set()).resolves.toBe(false);
  });
});

describe('a refused write', () => {
  it('is passed on as it is, with nothing read back', async () => {
    const refusal = new Error('OpenWA PUT failed (403): not an admin');
    profilePicture.mockResolvedValue(at('1_n'));
    setGroupPicture.mockRejectedValue(refusal);

    await expect(set()).rejects.toBe(refusal);
    expect(profilePicture).toHaveBeenCalledTimes(1);
  });
});
