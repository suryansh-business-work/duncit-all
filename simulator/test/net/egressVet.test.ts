import { describe, expect, it, vi } from 'vitest';
import { EgressProxy, type EgressDecision, type EgressOptions } from '../../src/net/egressProxy.ts';

const PUBLIC = '93.184.216.34';

interface Subject {
  proxy: EgressProxy;
  decisions: EgressDecision[];
  lookup: ReturnType<typeof vi.fn<NonNullable<EgressOptions['lookup']>>>;
}

function subject(addresses: readonly string[], allowPrivateNetwork = false): Subject {
  const decisions: EgressDecision[] = [];
  const lookup = vi.fn<NonNullable<EgressOptions['lookup']>>(async () => addresses.map((address) => ({ address })));
  const proxy = new EgressProxy({ hosts: ['app.duncit.test'], allowPrivateNetwork, onDecision: (decision) => decisions.push(decision), lookup });
  return { proxy, decisions, lookup };
}

describe('EgressProxy.vet', () => {
  it('answers with the address that was checked', async () => {
    const { proxy, decisions, lookup } = subject([PUBLIC, '2606:2800:220:1::1']);
    await expect(proxy.vet('app.duncit.test', 443)).resolves.toBe(PUBLIC);
    expect(lookup).toHaveBeenCalledExactlyOnceWith('app.duncit.test');
    expect(decisions).toEqual([{ host: 'app.duncit.test', port: 443, allowed: true, reason: 'ALLOWED' }]);
  });

  it('refuses a host that is not on the list, without asking DNS about it', async () => {
    const { proxy, decisions, lookup } = subject([PUBLIC]);
    await expect(proxy.vet('evil.test', 443)).resolves.toBeNull();
    expect(lookup).not.toHaveBeenCalled();
    expect(decisions).toEqual([{ host: 'evil.test', port: 443, allowed: false, reason: 'HOST' }]);
  });

  it.each([80, 8443, 22, 0])('refuses port %i, without asking DNS', async (port) => {
    const { proxy, decisions, lookup } = subject([PUBLIC]);
    await expect(proxy.vet('app.duncit.test', port)).resolves.toBeNull();
    expect(lookup).not.toHaveBeenCalled();
    expect(decisions).toEqual([{ host: 'app.duncit.test', port, allowed: false, reason: 'PORT' }]);
  });

  it.each(['10.0.0.5', '127.0.0.1', '169.254.169.254', '::1', '::ffff:172.17.0.1'])('refuses a name that points at %s', async (address) => {
    const { proxy, decisions } = subject([address]);
    await expect(proxy.vet('app.duncit.test', 443)).resolves.toBeNull();
    expect(decisions).toEqual([{ host: 'app.duncit.test', port: 443, allowed: false, reason: 'PRIVATE_ADDRESS' }]);
  });

  it('refuses a name with one private address among public ones, wherever it is in the answer', async () => {
    const last = subject([PUBLIC, '8.8.8.8', '192.168.1.10']);
    await expect(last.proxy.vet('app.duncit.test', 443)).resolves.toBeNull();
    expect(last.decisions[0]?.reason).toBe('PRIVATE_ADDRESS');
  });

  it('refuses a name nobody knows', async () => {
    const { proxy, decisions, lookup } = subject([]);
    lookup.mockRejectedValueOnce(new Error('ENOTFOUND'));
    await expect(proxy.vet('app.duncit.test', 443)).resolves.toBeNull();
    await expect(proxy.vet('app.duncit.test', 443)).resolves.toBeNull();
    expect(decisions.map((decision) => decision.reason)).toEqual(['DNS', 'DNS']);
  });

  it('reaches a local application, on its own port, only when the worker is told it may', async () => {
    const { proxy, decisions } = subject(['127.0.0.1'], true);
    await expect(proxy.vet('app.duncit.test', 5173)).resolves.toBe('127.0.0.1');
    await expect(proxy.vet('evil.test', 5173)).resolves.toBeNull();
    expect(decisions.map((decision) => decision.reason)).toEqual(['ALLOWED', 'HOST']);
  });

  it('asks this machine’s own resolver when it is given no other', async () => {
    const decisions: EgressDecision[] = [];
    const options = { hosts: ['localhost'], onDecision: (decision: EgressDecision) => decisions.push(decision) };
    const closed = new EgressProxy({ ...options, allowPrivateNetwork: false });
    const open = new EgressProxy({ ...options, allowPrivateNetwork: true });
    await expect(closed.vet('localhost', 443)).resolves.toBeNull();
    await expect(open.vet('localhost', 443)).resolves.toMatch(/^(?:127\.0\.0\.1|::1)$/);
    expect(decisions.map((decision) => decision.reason)).toEqual(['PRIVATE_ADDRESS', 'ALLOWED']);
  });
});
