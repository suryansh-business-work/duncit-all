import { describe, expect, it } from 'vitest';
import { blockedPage, hostOf } from '../../src/browser/blockedPage.ts';

describe('blockedPage', () => {
  it.each([
    ['BLOCKED_NAVIGATION', 'is not one of the hosts this application may open'],
    ['BLOCKED_HOST', 'is not one of the hosts this session may reach'],
    ['BLOCKED_READ_ONLY', 'may only be read in this session'],
  ] as const)('says why %s stopped the page', (verdict, reason) => {
    const page = blockedPage(verdict, 'https://duncit.test/policy/privacy-policy?ref=login');
    expect(page.status).toBe(403);
    expect(page.body).toContain(`<strong>duncit.test</strong> ${reason}`);
    expect(page.body).toContain(`data-simulator-blocked="${verdict}"`);
    expect(page.body).not.toContain('ref=login');
  });

  it('cannot be made to run what an address holds', () => {
    expect(blockedPage('BLOCKED_NAVIGATION', 'not a url <script>').body).toContain('<strong>That address</strong>');
    const body = blockedPage('BLOCKED_NAVIGATION', `https://a&b'c"d.test/`).body;
    expect(body).toContain('<strong>a&amp;b&#39;c&quot;d.test</strong>');
    expect(body).not.toContain(`a&b'c"d`);
  });

  it('names the host, or says it has none', () => {
    expect(hostOf('https://Legal.Duncit.test/a')).toBe('legal.duncit.test');
    expect(hostOf('::')).toBe('That address');
  });
});
