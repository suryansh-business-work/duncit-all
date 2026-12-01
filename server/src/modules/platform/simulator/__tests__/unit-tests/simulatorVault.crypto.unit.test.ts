import { randomBytes } from 'node:crypto';
import { currentVaultKeyId, hasDedicatedVaultKey, openVaultValue, sealVaultValue, vaultKeyIdOf } from '../../vault/simulatorVault.crypto';

const ACCOUNT = '64b7f0c2a1d3e4f5a6b7c8d9';
const OTHER = '64b7f0c2a1d3e4f5a6b7c8da';
const key = () => randomBytes(32);

const before = { keys: process.env.SIMULATOR_VAULT_KEYS, jwt: process.env.JWT_SECRET };
const put = (name: string, value: string | undefined) => {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
};

beforeEach(() => {
  put('SIMULATOR_VAULT_KEYS', undefined);
  put('JWT_SECRET', 'vault-unit-secret');
});
afterAll(() => {
  put('SIMULATOR_VAULT_KEYS', before.keys);
  put('JWT_SECRET', before.jwt);
});

const cannotOpen = 'A stored sign-in detail could not be opened';

describe('sealing', () => {
  it('opens what it sealed, for the same account and field only', () => {
    const stored = sealVaultValue('Pässwörd 🔑', ACCOUNT, 'password');
    expect(openVaultValue(stored, ACCOUNT, 'password')).toBe('Pässwörd 🔑');
    expect(() => openVaultValue(stored, OTHER, 'password')).toThrow(cannotOpen);
    expect(() => openVaultValue(stored, ACCOUNT, 'identifier')).toThrow(cannotOpen);
  });

  it('never shows the value, and never seals the same value the same way twice', () => {
    const one = sealVaultValue('hunter2-secret', ACCOUNT, 'password');
    const two = sealVaultValue('hunter2-secret', ACCOUNT, 'password');
    expect(one).not.toContain('hunter2');
    expect(one).not.toContain(Buffer.from('hunter2-secret').toString('base64'));
    expect(one).not.toBe(two);
    expect(one.split(':')).toHaveLength(5);
    expect(one.startsWith(`sv1:${currentVaultKeyId()}:`)).toBe(true);
  });

  it('keeps nothing as nothing', () => {
    expect(sealVaultValue('', ACCOUNT, 'password')).toBe('');
    expect(openVaultValue('', ACCOUNT, 'password')).toBe('');
  });
});

describe('tampering', () => {
  const parts = () => sealVaultValue('a secret value', ACCOUNT, 'password').split(':');
  const flip = (base64: string) => {
    const bytes = Buffer.from(base64, 'base64');
    bytes[0] ^= 1;
    return bytes.toString('base64');
  };

  it.each([
    ['the nonce', 2],
    ['the tag', 3],
    ['the text', 4],
  ])('does not open when %s was changed', (_what, index) => {
    const changed = parts();
    changed[index] = flip(changed[index]);
    expect(() => openVaultValue(changed.join(':'), ACCOUNT, 'password')).toThrow(cannotOpen);
  });

  it('does not open with a shortened tag, which would be far easier to forge', () => {
    for (const length of [4, 8, 12]) {
      const changed = parts();
      changed[3] = Buffer.from(changed[3], 'base64').subarray(0, length).toString('base64');
      expect(() => openVaultValue(changed.join(':'), ACCOUNT, 'password')).toThrow(cannotOpen);
    }
  });

  it.each([
    ['another version', (p: string[]) => ['sv2', ...p.slice(1)]],
    ['a key nobody holds', (p: string[]) => [p[0], 'deadbeef', ...p.slice(2)]],
    ['no nonce', (p: string[]) => [p[0], p[1], '', p[3], p[4]]],
    ['no tag', (p: string[]) => [p[0], p[1], p[2], '', p[4]]],
    ['no text', (p: string[]) => p.slice(0, 4)],
    ['plain text', () => ['hunter2']],
  ])('does not open with %s', (_what, change) => {
    expect(() => openVaultValue(change(parts()).join(':'), ACCOUNT, 'password')).toThrow(cannotOpen);
  });

  it('says nothing about the value in the refusal', () => {
    const changed = parts();
    changed[4] = flip(changed[4]);
    const refused = () => openVaultValue(changed.join(':'), ACCOUNT, 'password');
    expect(refused).toThrow(/^A stored sign-in detail could not be opened — it was sealed with another key or altered$/);
  });
});

describe('the key ring', () => {
  it('seals with the first key and opens with any of them', () => {
    const [older, newer] = [key().toString('base64'), key().toString('hex')];
    put('SIMULATOR_VAULT_KEYS', older);
    const old = sealVaultValue('kept', ACCOUNT, 'password');
    const oldId = currentVaultKeyId();

    put('SIMULATOR_VAULT_KEYS', ` ${newer} , ${older} ,`);
    expect(currentVaultKeyId()).not.toBe(oldId);
    expect(openVaultValue(old, ACCOUNT, 'password')).toBe('kept');
    expect(vaultKeyIdOf(sealVaultValue('new', ACCOUNT, 'password'))).toBe(currentVaultKeyId());
    expect(vaultKeyIdOf(old)).toBe(oldId);

    put('SIMULATOR_VAULT_KEYS', newer);
    expect(() => openVaultValue(old, ACCOUNT, 'password')).toThrow(cannotOpen);
  });

  it('still opens what was sealed before the vault had keys of its own', () => {
    const old = sealVaultValue('derived', ACCOUNT, 'password');
    expect(hasDedicatedVaultKey()).toBe(false);
    put('SIMULATOR_VAULT_KEYS', key().toString('base64'));
    expect(hasDedicatedVaultKey()).toBe(true);
    expect(openVaultValue(old, ACCOUNT, 'password')).toBe('derived');
  });

  it('does not open on a stack with another secret', () => {
    const stored = sealVaultValue('staging', ACCOUNT, 'password');
    put('JWT_SECRET', 'another-stack');
    expect(() => openVaultValue(stored, ACCOUNT, 'password')).toThrow(cannotOpen);
  });

  it('works with keys of its own and no JWT_SECRET', () => {
    put('JWT_SECRET', undefined);
    put('SIMULATOR_VAULT_KEYS', key().toString('hex'));
    expect(openVaultValue(sealVaultValue('own', ACCOUNT, 'password'), ACCOUNT, 'password')).toBe('own');
  });

  it('refuses to run with no key, or with one of the wrong size', () => {
    put('JWT_SECRET', undefined);
    expect(() => sealVaultValue('x', ACCOUNT, 'password')).toThrow('The simulator vault has no key');
    put('SIMULATOR_VAULT_KEYS', randomBytes(16).toString('base64'));
    expect(() => currentVaultKeyId()).toThrow('must be 32-byte keys');
  });

  it('knows a value that is not sealed', () => {
    expect(vaultKeyIdOf('plain')).toBe('');
    expect(vaultKeyIdOf('sv1:abcd1234:n:t:c')).toBe('abcd1234');
  });
});
