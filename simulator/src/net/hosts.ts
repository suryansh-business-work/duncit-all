import { BlockList, isIP } from 'node:net';

/**
 * Which hosts a browser may reach, and which addresses no browser may.
 *
 * Host rules are exact names. There is no wildcard on purpose: a staging
 * session that could reach every duncit.com host could reach production, and
 * the whole point of the environment picker is that it cannot.
 */

const IPV4_RANGES: readonly (readonly [string, number])[] = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 3],
];

const IPV6_RANGES: readonly (readonly [string, number])[] = [
  ['::', 127],
  ['64:ff9b::', 96],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
];

const privateRanges = new BlockList();
for (const [range, prefix] of IPV4_RANGES) privateRanges.addSubnet(range, prefix, 'ipv4');
for (const [range, prefix] of IPV6_RANGES) privateRanges.addSubnet(range, prefix, 'ipv6');

const MAPPED_IPV4 = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i;

/** Loopback, this LAN, the Docker network, the cloud metadata service, multicast. */
export function isPrivateAddress(address: string): boolean {
  const plain = MAPPED_IPV4.exec(address)?.[1] ?? address;
  const family = isIP(plain);
  if (family === 0) return true;
  return privateRanges.check(plain, family === 4 ? 'ipv4' : 'ipv6');
}

const normalizeHost = (host: string): string => host.trim().toLowerCase().replace(/\.$/, '');

export class HostRules {
  private readonly hosts: ReadonlySet<string>;

  constructor(hosts: readonly string[]) {
    this.hosts = new Set(hosts.map(normalizeHost).filter(Boolean));
  }

  allows(host: string): boolean {
    return this.hosts.has(normalizeHost(host));
  }

  /** The address is on an allowed host, over a scheme a page may load from. */
  allowsUrl(raw: string): boolean {
    if (!URL.canParse(raw)) return false;
    const url = new URL(raw);
    return (url.protocol === 'https:' || url.protocol === 'http:') && this.allows(url.hostname);
  }
}
