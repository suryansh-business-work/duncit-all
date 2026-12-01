import { accountLinks, asWebUrl, parseLink, sourceKey, type ParsedLink } from '../../competitor.links';
import type { SourceKind } from '../../competitor.types';

/**
 * Telling a pasted link or handle apart: which network, which account, and
 * everything that must be refused because the server will fetch it and people
 * will open it.
 */

const of = (raw: string, wanted: SourceKind | null = null): [string, string, string] | null => {
  const link = parseLink(raw, wanted);
  return link ? [link.kind, link.handle, link.url] : null;
};

describe('an address of a network', () => {
  it.each([
    ['https://www.instagram.com/Misfits.India/', 'INSTAGRAM', 'misfits.india', 'https://www.instagram.com/misfits.india/'],
    ['instagram.com/misfits?igsh=abc#reels', 'INSTAGRAM', 'misfits', 'https://www.instagram.com/misfits/'],
    ['https://m.youtube.com/@MisfitsTV/videos', 'YOUTUBE', '@MisfitsTV', 'https://www.youtube.com/@MisfitsTV'],
    ['https://youtube.com/channel/UCabcdefghijklmnopqrstuv', 'YOUTUBE', 'UCabcdefghijklmnopqrstuv', 'https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv'],
    ['https://youtube.com/c/Misfits', 'YOUTUBE', '@Misfits', 'https://www.youtube.com/@Misfits'],
    ['https://youtube.com/user/@Misfits', 'YOUTUBE', '@Misfits', 'https://www.youtube.com/@Misfits'],
    ['https://threads.net/@Misfits', 'THREADS', 'misfits', 'https://www.threads.com/@misfits'],
    ['https://twitter.com/Misfits?s=20', 'X', 'Misfits', 'https://x.com/Misfits'],
    ['https://x.com/misfits', 'X', 'misfits', 'https://x.com/misfits'],
    ['https://in.linkedin.com/company/misfits/about', 'LINKEDIN', 'company/misfits', 'https://www.linkedin.com/company/misfits/'],
    ['https://t.me/s/misfits', 'TELEGRAM', 'misfits', 'https://t.me/misfits'],
    ['https://telegram.me/misfits', 'TELEGRAM', 'misfits', 'https://t.me/misfits'],
    ['https://play.google.com/store/apps/details?id=in.misfits.app&hl=hi', 'PLAY_STORE', 'in.misfits.app', 'https://play.google.com/store/apps/details?id=in.misfits.app'],
    ['https://apps.apple.com/in/app/misfits/id1234567890?mt=8', 'APP_STORE', '1234567890', 'https://apps.apple.com/app/id1234567890'],
    ['https://itunes.apple.com/app/id99', 'APP_STORE', '99', 'https://apps.apple.com/app/id99'],
  ])('%s', (raw, kind, handle, url) => {
    expect(of(raw)).toEqual([kind, handle, url]);
  });

  it.each([
    ['https://www.facebook.com/Misfits.Club/?ref=page', 'FACEBOOK', 'Misfits.Club'],
    ['https://fb.com/pages/Misfits', 'FACEBOOK', 'Misfits'],
    ['https://facebook.com/pages/Misfits/100042', 'FACEBOOK', '100042'],
    ['https://facebook.com/people/Asha/100042', 'FACEBOOK', '100042'],
    ['https://facebook.com/groups/lucknow.runners/about', 'FACEBOOK', 'lucknow.runners'],
    ['https://facebook.com/groups/lucknow.runners', 'FACEBOOK', 'lucknow.runners'],
    ['https://facebook.com/profile.php?id=100042', 'FACEBOOK', '100042'],
    ['https://in.pinterest.com/misfits/', 'PINTEREST', 'misfits'],
    ['https://chat.whatsapp.com/AbCdEf123', 'WHATSAPP_GROUP', 'AbCdEf123'],
    ['https://chat.whatsapp.com/invite/AbCdEf123', 'WHATSAPP_GROUP', 'AbCdEf123'],
  ])('%s keeps the address it was given', (raw, kind, handle) => {
    expect(of(raw)?.slice(0, 2)).toEqual([kind, handle]);
    expect(of(raw)?.[2]).toBe(raw);
  });

  it.each(['https://maps.app.goo.gl/AbC', 'https://www.google.co.in/maps/place/Misfits+Cafe', 'https://maps.google.com/?cid=12', 'https://g.page/misfits'])('%s is a place on the map', (raw) => {
    expect(of(raw)).toEqual(['GOOGLE_PLACE', '', raw]);
  });

  it.each(['https://google.evil.com/maps', 'https://notgoogle.com/maps/place/x', 'https://maps.google.evil.in/maps'])('%s is a page of that site, not a place on the map', (raw) => {
    expect(of(raw)?.[0]).toBe('REFERENCE');
  });

  it('keeps an address whose percent-encoding is broken as it is, instead of failing', () => {
    expect(of('https://x.com/%E0%A4%A')).toEqual(['X', '%E0%A4%A', 'https://x.com/%E0%A4%A']);
    expect(of('https://x.com/mis%66its')?.[1]).toBe('misfits');
  });
});

describe('a network page that is no account', () => {
  it.each([
    'https://www.instagram.com/p/C1abc/',
    'https://www.instagram.com/reel/C1abc/',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtu.be/dQw4w9WgXcQ',
    'https://www.youtube.com/c',
    'https://www.linkedin.com/posts/misfits-123',
    'https://www.linkedin.com/company',
    'https://t.me/+AbCdEfPrivate',
    'https://t.me/joinchat/AbCdEf',
    'https://facebook.com/profile.php',
    'https://facebook.com/sharer/sharer.php?u=x',
    'https://play.google.com/store',
    'https://apps.apple.com/in/genre/ios',
  ])('%s is kept as one page to read', (raw) => {
    expect(of(raw)).toEqual(['REFERENCE', '', raw]);
  });

  it.each([
    ['a post of somebody', ['https://x.com/techcrunch/status/123', 'https://www.threads.net/@someone/post/abc', 'https://www.instagram.com/someone/reel/C1abc/', 'https://www.instagram.com/someone/p/C1abc/', 'https://facebook.com/someone/posts/123', 'https://www.facebook.com/someone/videos/123', 'https://t.me/someone/42', 'https://t.me/s/someone/42', 'https://x.com/someone/media/1']],
    ['a board or a pin', ['https://www.pinterest.com/pin/123456/', 'https://www.pinterest.com/misfits/game-nights/', 'https://in.pinterest.com/ideas/', 'https://www.pinterest.com/today/']],
    ['a share button', ['https://pinterest.com/pin/create/button/?url=x', 'https://t.me/share/url?url=https://a.in', 'https://t.me/share', 'https://www.facebook.com/dialog/share?x', 'https://www.facebook.com/sharer.php?u=x', 'https://www.facebook.com/plugins/like.php?href=x', 'https://twitter.com/share?text=x', 'https://x.com/intent/tweet?text=x']],
    ['a page of the network itself', ['https://x.com/i/communities/1', 'https://x.com/i', 'https://x.com/hashtag/games', 'https://www.instagram.com/accounts/login/', 'https://www.instagram.com/stories/misfits/123/', 'https://www.facebook.com/events/123', 'https://www.facebook.com/events', 'https://www.facebook.com/photo.php?fbid=1', 'https://www.facebook.com/photo/?fbid=1', 'https://www.facebook.com/story.php?id=1', 'https://www.facebook.com/permalink.php?id=1', 'https://www.facebook.com/marketplace/lucknow', 'https://t.me/c/123/4', 'https://t.me/addstickers/pack', 'https://t.me/proxy?server=x', 'https://t.me/s']],
    ['a script, a pixel or a way in', ['https://www.facebook.com/tr?id=1', 'https://www.facebook.com/l.php?u=x', 'https://www.facebook.com/home.php', 'https://www.facebook.com/login.php', 'https://twitter.com/widgets.js', 'https://x.com/account', 'https://x.com/download', 'https://www.instagram.com/developer/', 'https://t.me/boost', 'https://t.me/$invoice', 'https://www.youtube.com/@']],
    ['a post in a group', ['https://www.facebook.com/groups/runners/posts/1', 'https://www.facebook.com/groups/runners/permalink', 'https://www.facebook.com/people/Asha/100042/photos']],
    ['a page of a store', ['https://play.google.com/store/apps/details', 'https://play.google.com/store/apps/details?hl=en', 'https://play.google.com/store/apps/dev?id=123', 'https://play.google.com/store/apps/developer?id=Misfits', 'https://play.google.com/store/apps/collection/x?id=1', 'https://apps.apple.com/in/developer/misfits']],
  ])('is %s, kept as one page to read and never as an account', (_what, addresses) => {
    for (const raw of addresses) expect(of(raw)).toEqual(['REFERENCE', '', raw]);
    expect(accountLinks(addresses.map((href) => `<a href="${href}">x</a>`).join(''), 'https://misfits.in/')).toEqual([]);
  });

  it.each([
    ['https://www.instagram.com/misfits/reels/', 'misfits'],
    ['https://www.instagram.com/misfits/tagged/', 'misfits'],
    ['https://x.com/misfits/with_replies', 'misfits'],
    ['https://www.facebook.com/misfits/About/', 'misfits'],
    ['https://www.facebook.com/misfits/photos', 'misfits'],
    ['https://www.pinterest.com/misfits/_created/', 'misfits'],
    ['https://www.threads.net/@misfits/replies', 'misfits'],
    ['https://www.linkedin.com/company/misfits/posts/', 'company/misfits'],
    ['https://t.me/misfits?before=40', 'misfits'],
    ['https://t.me/s/misfits', 'misfits'],
  ])('%s is still the account', (raw, handle) => {
    expect(of(raw)?.[1]).toBe(handle);
  });

  it.each(['www.instagram.com', 'www.youtube.com', 'www.facebook.com', 'x.com', 'www.linkedin.com', 'www.pinterest.com', 't.me', 'chat.whatsapp.com', 'play.google.com'])('is a page even at the root of %s, never a website to crawl', (host) => {
    expect(of(`https://${host}`)).toEqual(['REFERENCE', '', `https://${host}/`]);
  });
});

describe('a website and a page of one', () => {
  it('is the whole site at its root, whatever was on the end', () => {
    expect(of('misfits.net.in')).toEqual(['WEBSITE', 'misfits.net.in', 'https://misfits.net.in/']);
    expect(of('http://WWW.Misfits.net.in/?utm_source=x#top')).toEqual(['WEBSITE', 'misfits.net.in', 'http://www.misfits.net.in/']);
  });

  it('is one page below the root, without its #section', () => {
    expect(of('https://misfits.net.in/pricing?plan=pro#gold')).toEqual(['REFERENCE', '', 'https://misfits.net.in/pricing?plan=pro']);
  });

  it('is what it was said to be', () => {
    expect(of('https://misfits.net.in/pricing', 'WEBSITE')).toEqual(['WEBSITE', 'misfits.net.in', 'https://misfits.net.in/']);
    expect(of('https://misfits.net.in', 'REFERENCE')).toEqual(['REFERENCE', '', 'https://misfits.net.in/']);
    expect(of('https://www.instagram.com/misfits', 'REFERENCE')).toEqual(['REFERENCE', '', 'https://www.instagram.com/misfits']);
  });

  it('is nothing when another network was asked for', () => {
    expect(of('https://misfits.net.in', 'INSTAGRAM')).toBeNull();
    expect(of('https://www.youtube.com/@misfits', 'INSTAGRAM')).toBeNull();
    expect(of('https://www.instagram.com/p/C1abc', 'INSTAGRAM')).toBeNull();
  });
});

describe('a handle typed with a network picked', () => {
  it.each<[string, SourceKind, string, string]>([
    ['@Misfits.India', 'INSTAGRAM', 'misfits.india', 'https://www.instagram.com/misfits.india/'],
    [' misfits ', 'YOUTUBE', '@misfits', 'https://www.youtube.com/@misfits'],
    ['UCabcdefghijklmnopqrstuv', 'YOUTUBE', 'UCabcdefghijklmnopqrstuv', 'https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv'],
    ['@Misfits', 'THREADS', 'misfits', 'https://www.threads.com/@misfits'],
    ['@Misfits', 'X', 'Misfits', 'https://x.com/Misfits'],
    ['misfits', 'TELEGRAM', 'misfits', 'https://t.me/misfits'],
    ['in.misfits.app', 'PLAY_STORE', 'in.misfits.app', 'https://play.google.com/store/apps/details?id=in.misfits.app'],
    ['1234567890', 'APP_STORE', '1234567890', 'https://apps.apple.com/app/id1234567890'],
  ])('%s on %s', (raw, kind, handle, url) => {
    expect(of(raw, kind)).toEqual([kind, handle, url]);
  });

  it.each<[string, SourceKind]>([
    ['mis fits', 'INSTAGRAM'],
    ['.misfits', 'INSTAGRAM'],
    ['mis fits', 'YOUTUBE'],
    ['mis!fits', 'THREADS'],
    ['mis fits', 'X'],
    ['mis fits', 'TELEGRAM'],
    ['misfits', 'PLAY_STORE'],
    ['id12', 'APP_STORE'],
    ['misfits', 'LINKEDIN'],
    ['misfits', 'WHATSAPP_GROUP'],
  ])('"%s" is not a name on %s', (raw, kind) => {
    expect(of(raw, kind)).toBeNull();
  });

  it('means nothing without a network', () => {
    expect(of('misfits')).toBeNull();
    expect(of('@misfits')).toBeNull();
  });
});

describe('what is refused', () => {
  it.each([
    '',
    '   ',
    'javascript:alert(1)',
    'javascript://misfits.in/%0aalert(1)',
    'ftp://misfits.in/',
    'file:///etc/passwd',
    'data:text/html,hello',
    'https://user:pass@misfits.in/',
    'https://user@misfits.in/',
    'mailto:hello@misfits.in',
    'https://localhost/',
    'http://intranet',
    'https://mis fits.in',
    'https://[::1]/',
    '2024',
    '12345',
    '10.0.0.1',
    'https://93.184.216.34/about',
    'https://0x7f.1/',
    '192.168.1.4:8080',
    'https://misfits.123/',
    'https://exa mple.com',
    'https://misfits..in:port/',
  ])('%s', (raw) => {
    expect(of(raw)).toBeNull();
  });

  it('but not a name written in another script, or one whose ending has a digit in it', () => {
    expect(of('https://खेल.भारत/')?.slice(0, 2)).toEqual(['WEBSITE', 'xn--21b0d0c.xn--h2brj9c']);
    expect(of('https://misfits2024.in')?.[1]).toBe('misfits2024.in');
  });

  it('refuses an address longer than the limit, and takes one just inside it', () => {
    const base = 'https://misfits.in/';
    expect(asWebUrl(base + 'a'.repeat(500 - base.length))?.pathname).toHaveLength(501 - base.length);
    expect(asWebUrl(base + 'a'.repeat(501 - base.length))).toBeNull();
  });
});

describe('whether two are the same place', () => {
  const key = (raw: string) => sourceKey(parseLink(raw) as ParsedLink);

  it('is, however the same account was pasted', () => {
    const keys = ['https://www.instagram.com/misfits/', 'instagram.com/MISFITS?igsh=1', 'http://instagram.com/@misfits'].map(key);
    expect(new Set(keys)).toEqual(new Set(['INSTAGRAM:misfits']));
    expect(key('https://twitter.com/Misfits')).toBe(key('x.com/misfits'));
    expect(key('http://www.misfits.in')).toBe(key('https://misfits.in/?utm=1'));
  });

  it('is the address without its scheme, www and last slash, for a page that names no account', () => {
    expect(key('https://www.misfits.in/pricing/')).toBe('REFERENCE:misfits.in/pricing');
    expect(key('http://misfits.in/pricing')).toBe('REFERENCE:misfits.in/pricing');
  });

  it('is not, on two networks or for two pages', () => {
    expect(key('https://x.com/misfits')).not.toBe(key('https://threads.net/@misfits'));
    expect(key('https://misfits.in/a')).not.toBe(key('https://misfits.in/b'));
  });
});

describe('the accounts a page names', () => {
  const hrefs = (...list: string[]) => list.map((href) => `<a class="x" href="${href}">link</a>`).join('\n');
  const found = (html: string, limit?: number) => accountLinks(html, 'https://misfits.in/', limit).map(({ kind, handle }) => `${kind}:${handle}`);

  it('takes each account once, in the order it is named, and nothing else', () => {
    const html = hrefs(
      'https://www.instagram.com/misfits/',
      '/about',
      'mailto:hello@misfits.in',
      'https://partner.example.org/',
      'https://instagram.com/Misfits?igsh=1',
      'https://www.instagram.com/p/C1abc/',
      'https://chat.whatsapp.com/AbC',
      'https://maps.app.goo.gl/AbC',
      'https://www.linkedin.com/company/misfits',
      'https://play.google.com/store/apps/details?id=in.misfits',
      'http://',
      'https://x.com/#top'
    );
    expect(found(html)).toEqual(['INSTAGRAM:misfits', 'LINKEDIN:company/misfits', 'PLAY_STORE:in.misfits']);
  });

  it('reads single-quoted and protocol-relative links too', () => {
    expect(found(`<a HREF='//www.youtube.com/@misfits'>`)).toEqual(['YOUTUBE:@misfits']);
  });

  it('stops at the limit', () => {
    const many = hrefs(...Array.from({ length: 20 }, (_unused, index) => `https://x.com/misfits${index}`));
    expect(found(many)).toHaveLength(12);
    expect(found(many, 2)).toEqual(['X:misfits0', 'X:misfits1']);
  });

  it('is none for a page without links', () => {
    expect(found('<p>No links at all</p>')).toEqual([]);
  });
});
