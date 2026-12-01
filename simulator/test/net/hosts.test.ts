import { describe, expect, it } from 'vitest';
import { HostRules, isPrivateAddress } from '../../src/net/hosts.ts';

describe('isPrivateAddress', () => {
  it.each([
    '0.0.0.0',
    '10.1.2.3',
    '100.64.0.1',
    '100.127.255.255',
    '127.0.0.1',
    '169.254.169.254',
    '172.16.0.1',
    '172.31.255.255',
    '192.0.0.8',
    '192.168.1.1',
    '198.18.0.1',
    '224.0.0.1',
    '255.255.255.255',
    '::',
    '::1',
    '64:ff9b::7f00:1',
    'fd00::1',
    'fe80::1',
    'fe80::1%eth0',
    'ff02::1',
    '::ffff:127.0.0.1',
    '::FFFF:10.0.0.1',
    '::ffff:7f00:1',
  ])('keeps a browser away from %s', (address) => {
    expect(isPrivateAddress(address)).toBe(true);
  });

  it.each([
    '8.8.8.8',
    '100.63.255.255',
    '100.128.0.1',
    '172.15.0.1',
    '172.32.0.1',
    '192.0.1.1',
    '198.20.0.1',
    '223.255.255.255',
    '2606:4700::1111',
    '::ffff:8.8.8.8',
  ])('lets a browser reach %s', (address) => {
    expect(isPrivateAddress(address)).toBe(false);
  });

  it.each(['', 'localhost', '999.1.1.1', '::ffff:999.1.1.1'])('treats what is not an address (%j) as private', (address) => {
    expect(isPrivateAddress(address)).toBe(true);
  });
});

describe('HostRules', () => {
  const rules = new HostRules(['App.Duncit.Test', ' api.duncit.test. ', '', '  ']);

  it('matches exact names, whatever their case, spaces or final dot', () => {
    expect(rules.allows('app.duncit.test')).toBe(true);
    expect(rules.allows('APP.DUNCIT.TEST.')).toBe(true);
    expect(rules.allows('api.duncit.test')).toBe(true);
  });

  it('has no wildcard: a sub-domain, a parent or a look-alike is another host', () => {
    expect(rules.allows('evil.app.duncit.test')).toBe(false);
    expect(rules.allows('duncit.test')).toBe(false);
    expect(rules.allows('app.duncit.test.evil.test')).toBe(false);
  });

  it('never allows an empty name, even when an empty rule was given', () => {
    expect(rules.allows('')).toBe(false);
    expect(rules.allows('.')).toBe(false);
  });

  it('allows addresses on those hosts over http and https only', () => {
    expect(rules.allowsUrl('https://app.duncit.test/a?b=c')).toBe(true);
    expect(rules.allowsUrl('http://app.duncit.test:3000/')).toBe(true);
    expect(rules.allowsUrl('https://app.duncit.test@evil.test/')).toBe(false);
    expect(rules.allowsUrl('ftp://app.duncit.test/')).toBe(false);
    expect(rules.allowsUrl('javascript:alert(1)')).toBe(false);
    expect(rules.allowsUrl('file:///etc/passwd')).toBe(false);
    expect(rules.allowsUrl('not an address')).toBe(false);
  });
});
