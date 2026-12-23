/**
 * Domain health: SPF, DKIM, DMARC, MX and blocklists read from DNS, scored out
 * of 100 and kept. A missing record is "not there"; any other DNS failure is
 * an error (or, for a blocklist, "could not be asked").
 */
import { resolve4, resolveMx, resolveTxt } from 'node:dns/promises';
import { WarmupDomainCheckModel } from '../../warmup.model';
import { blocklistStatus, checkDomain, DKIM_SELECTORS, DOMAIN_BLOCKLISTS, domainScore, findRecord } from '../../warmup.dns';

jest.mock('node:dns/promises', () => ({ resolve4: jest.fn(), resolveMx: jest.fn(), resolveTxt: jest.fn() }));
jest.mock('../../warmup.model', () => ({ WarmupDomainCheckModel: { updateOne: jest.fn() } }));

const r4 = resolve4 as jest.Mock;
const mx = resolveMx as jest.Mock;
const txt = resolveTxt as jest.Mock;
const updateOne = WarmupDomainCheckModel.updateOne as jest.Mock;

const dnsError = (code: string) => Object.assign(new Error(code), { code });
const NOW = new Date('2026-12-23T10:00:00Z');

beforeEach(() => jest.resetAllMocks());

describe('findRecord', () => {
  it('finds the record by its prefix, case-insensitively, or gives empty text', () => {
    expect(findRecord(['google-site-verification=x', 'V=SPF1 include:_spf.google.com ~all'], 'v=spf1')).toBe('V=SPF1 include:_spf.google.com ~all');
    expect(findRecord(['other'], 'v=spf1')).toBe('');
  });
});

describe('domainScore', () => {
  const full = { spf: 'v=spf1', dkim_selectors: ['google'], dmarc: 'v=DMARC1; p=reject', mx: ['mx.google.com'], blacklisted_on: [] };
  it('gives 100 to a fully set-up, unlisted domain', () => {
    expect(domainScore(full)).toBe(100);
  });
  it('gives DMARC 15 while its policy is none', () => {
    expect(domainScore({ ...full, dmarc: 'v=DMARC1; P=NONE' })).toBe(90);
  });
  it('gives 0 to a listed domain with nothing published', () => {
    expect(domainScore({ spf: '', dkim_selectors: [], dmarc: '', mx: [], blacklisted_on: ['dbl.spamhaus.org'] })).toBe(0);
  });
});

describe('blocklistStatus', () => {
  it('sorts each list into listed or unchecked (the list refused to answer)', async () => {
    r4.mockImplementation(async (name: string) => {
      if (name.endsWith('dbl.spamhaus.org')) return ['127.0.1.2'];
      if (name.endsWith('multi.uribl.com')) return ['127.0.0.1'];
      return ['127.0.0.2'];
    });
    await expect(blocklistStatus('duncit.com')).resolves.toEqual({ listed: ['dbl.spamhaus.org', 'multi.surbl.org'], unchecked: ['multi.uribl.com'] });
    expect(r4).toHaveBeenCalledWith('duncit.com.dbl.spamhaus.org');
  });

  it('counts a refusal and a failed lookup as unchecked, and no answer as clean', async () => {
    r4.mockImplementation(async (name: string) => {
      if (name.endsWith('dbl.spamhaus.org')) return ['127.255.255.254'];
      if (name.endsWith('multi.surbl.org')) throw dnsError('ETIMEOUT');
      throw dnsError('ENODATA');
    });
    await expect(blocklistStatus('duncit.com')).resolves.toEqual({ listed: [], unchecked: ['dbl.spamhaus.org', 'multi.surbl.org'] });
  });

  it('treats a failure with no code as could-not-ask', async () => {
    r4.mockRejectedValue(null);
    const out = await blocklistStatus('duncit.com');
    expect(out.unchecked).toEqual(DOMAIN_BLOCKLISTS.map((l) => l.zone).sort());
  });
});

describe('checkDomain', () => {
  it('reads every record, scores the domain and keeps the result under its lower-case name', async () => {
    txt.mockImplementation(async (name: string) => {
      if (name === 'duncit.com') return [['v=spf1 include:_spf.google.com', ' ~all'], ['other']];
      if (name === '_dmarc.duncit.com') return [['v=DMARC1; p=quarantine']];
      if (name === 'google._domainkey.duncit.com') return [['v=DKIM1; k=rsa; p=MIIB']];
      if (name === 'k1._domainkey.duncit.com') return [['v=DKIM1; no key']];
      if (name === 's1._domainkey.duncit.com') throw dnsError('ESERVFAIL');
      throw dnsError('ENOTFOUND');
    });
    mx.mockResolvedValue([
      { exchange: 'alt1.aspmx.l.google.com', priority: 5 },
      { exchange: 'aspmx.l.google.com', priority: 1 },
    ]);
    r4.mockRejectedValue(dnsError('ENOTFOUND'));

    const out = await checkDomain(' Duncit.COM ', NOW);
    expect(out).toEqual({
      domain: 'duncit.com',
      spf: 'v=spf1 include:_spf.google.com ~all',
      dmarc: 'v=DMARC1; p=quarantine',
      dkim_selectors: ['google'],
      mx: ['aspmx.l.google.com', 'alt1.aspmx.l.google.com'],
      blacklisted_on: [],
      unchecked_lists: [],
      checked_at: NOW,
      score: 100,
    });
    expect(updateOne).toHaveBeenCalledWith({ domain: 'duncit.com' }, { $set: out }, { upsert: true });
    expect(txt).toHaveBeenCalledTimes(2 + DKIM_SELECTORS.length);
  });

  it('scores a domain with no records and no MX', async () => {
    txt.mockRejectedValue(dnsError('ENODATA'));
    mx.mockRejectedValue(dnsError('ENOTFOUND'));
    r4.mockRejectedValue(dnsError('ENOTFOUND'));
    await expect(checkDomain('empty.example')).resolves.toMatchObject({ spf: '', dmarc: '', dkim_selectors: [], mx: [], score: 15 });
  });

  it('fails when DNS itself fails for the root TXT or MX lookup', async () => {
    txt.mockRejectedValue(dnsError('ETIMEOUT'));
    mx.mockResolvedValue([]);
    r4.mockRejectedValue(dnsError('ENOTFOUND'));
    await expect(checkDomain('duncit.com', NOW)).rejects.toThrow('ETIMEOUT');

    txt.mockResolvedValue([]);
    mx.mockRejectedValue(dnsError('ESERVFAIL'));
    await expect(checkDomain('duncit.com', NOW)).rejects.toThrow('ESERVFAIL');
    expect(updateOne).not.toHaveBeenCalled();
  });
});
