import { resolve4, resolveMx, resolveTxt } from 'node:dns/promises';
import { WarmupDomainCheckModel, type IWarmupDomainCheck } from './warmup.model';

/**
 * Domain health, the checks every warm-up vendor shows next to the score:
 * SPF, DKIM and DMARC published, MX present, and the domain on none of the
 * domain blocklists. Without SPF, DKIM and DMARC no amount of warm-up keeps
 * mail out of Spam (Gmail's 2024 sender rules require them).
 */

/** DKIM selectors worth trying: Google Workspace's, then the common defaults. */
export const DKIM_SELECTORS = ['google', 'default', 'selector1', 'selector2', 'k1', 's1', 'mail'];

/**
 * Domain blocklists and the answers that mean "query refused" rather than
 * "listed" (both refuse lookups through big public resolvers).
 */
export const DOMAIN_BLOCKLISTS: { zone: string; refused: (ip: string) => boolean }[] = [
  { zone: 'dbl.spamhaus.org', refused: (ip) => ip.startsWith('127.255.255.') },
  { zone: 'multi.uribl.com', refused: (ip) => ip === '127.0.0.1' },
  { zone: 'multi.surbl.org', refused: (ip) => ip === '127.0.0.1' },
];

const NO_RECORD = new Set(['ENOTFOUND', 'ENODATA']);
const isNoRecord = (error: unknown) => NO_RECORD.has((error as { code?: string })?.code ?? '');

async function txt(name: string): Promise<string[]> {
  try {
    return (await resolveTxt(name)).map((parts) => parts.join(''));
  } catch (error) {
    if (isNoRecord(error)) return [];
    throw error;
  }
}

export const findRecord = (records: string[], prefix: string) => records.find((r) => r.toLowerCase().startsWith(prefix)) ?? '';

async function dkimSelectors(domain: string): Promise<string[]> {
  const found = await Promise.all(
    DKIM_SELECTORS.map(async (selector) => ((await txt(`${selector}._domainkey.${domain}`).catch(() => [])).some((r) => r.includes('p=')) ? selector : ''))
  );
  return found.filter(Boolean);
}

async function mxHosts(domain: string): Promise<string[]> {
  try {
    return (await resolveMx(domain)).sort((a, b) => a.priority - b.priority).map((m) => m.exchange);
  } catch (error) {
    if (isNoRecord(error)) return [];
    throw error;
  }
}

/** Which blocklists list the domain, and which could not be asked. */
export async function blocklistStatus(domain: string): Promise<{ listed: string[]; unchecked: string[] }> {
  const listed: string[] = [];
  const unchecked: string[] = [];
  await Promise.all(
    DOMAIN_BLOCKLISTS.map(async (list) => {
      try {
        const ips = await resolve4(`${domain}.${list.zone}`);
        if (ips.some(list.refused)) unchecked.push(list.zone);
        else listed.push(list.zone);
      } catch (error) {
        if (!isNoRecord(error)) unchecked.push(list.zone);
      }
    })
  );
  return { listed: listed.sort(), unchecked: unchecked.sort() };
}

/** Out of 100: SPF 25, DKIM 25, DMARC 25 (15 while its policy is none), MX 10, on no blocklist 15. */
export function domainScore(check: Pick<IWarmupDomainCheck, 'spf' | 'dmarc' | 'dkim_selectors' | 'mx' | 'blacklisted_on'>): number {
  let score = 0;
  if (check.spf) score += 25;
  if (check.dkim_selectors.length) score += 25;
  if (check.dmarc) score += /p=none/i.test(check.dmarc) ? 15 : 25;
  if (check.mx.length) score += 10;
  if (check.blacklisted_on.length === 0) score += 15;
  return score;
}

export type DomainCheck = Omit<IWarmupDomainCheck, '_id'>;

/** Check one domain now and keep the result. */
export async function checkDomain(domain: string, now = new Date()): Promise<DomainCheck> {
  const name = domain.trim().toLowerCase();
  const [root, dmarc, dkim, mx, lists] = await Promise.all([txt(name), txt(`_dmarc.${name}`), dkimSelectors(name), mxHosts(name), blocklistStatus(name)]);
  const found = {
    domain: name,
    spf: findRecord(root, 'v=spf1'),
    dmarc: findRecord(dmarc, 'v=dmarc1'),
    dkim_selectors: dkim,
    mx,
    blacklisted_on: lists.listed,
    unchecked_lists: lists.unchecked,
    checked_at: now,
  };
  const result = { ...found, score: domainScore(found) };
  await WarmupDomainCheckModel.updateOne({ domain: name }, { $set: result }, { upsert: true });
  return result;
}
