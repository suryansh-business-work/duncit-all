// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { refreshBrandLogos } from '../../src/widgets/brand-logo';

const API = 'https://api.test/graphql';
const OLD = 'https://cdn.test/old.png';
const NEW = 'https://cdn.test/new.png';
const FOOT = 'https://cdn.test/foot.png';

/** jsdom fetches no pictures, so each test says whether the new one arrived. */
let probes: FakePicture[] = [];
class FakePicture extends EventTarget {
  src = '';
  constructor() {
    super();
    probes.push(this);
  }
}
const arrive = () => probes.forEach((probe) => probe.dispatchEvent(new Event('load')));

const fetchMock = vi.fn();
const answers = (branding: unknown) => fetchMock.mockResolvedValue({ json: async () => ({ data: { branding } }) });

const mark = (variant: string, inside: string) => `<a class="duncit-mark" data-brand-logo="${variant}" data-graphql="${API}">${inside}</a>`;
const picture = (src: string) => `<img src="${src}" alt="Duncit">`;
const sources = () => [...document.querySelectorAll('img')].map((img) => img.getAttribute('src'));

beforeEach(() => {
  probes = [];
  vi.stubGlobal('Image', FakePicture);
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  fetchMock.mockReset();
});

describe('refreshBrandLogos', () => {
  it('asks Branding once and redraws every mark built with an older logo', async () => {
    document.body.innerHTML = mark('header', picture(OLD)) + mark('footer', picture(OLD));
    answers({ website_header_logo_url: NEW, website_footer_logo_url: FOOT });

    await refreshBrandLogos();
    expect(sources()).toEqual([OLD, OLD]);
    arrive();

    expect(sources()).toEqual([NEW, FOOT]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(API);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).query).toContain('website_header_logo_url website_footer_logo_url');
  });

  it('gives the footer the header logo when it has none of its own', async () => {
    document.body.innerHTML = mark('footer', picture(OLD));
    answers({ website_header_logo_url: NEW, website_footer_logo_url: '' });

    await refreshBrandLogos();
    arrive();

    expect(sources()).toEqual([NEW]);
  });

  it('changes only the footer when Branding holds a footer logo and no header logo', async () => {
    document.body.innerHTML = mark('header', picture(OLD)) + mark('footer', picture(OLD));
    answers({ website_header_logo_url: null, website_footer_logo_url: FOOT });

    await refreshBrandLogos();
    arrive();

    expect(sources()).toEqual([OLD, FOOT]);
  });

  it('loads nothing when the page already shows the current logo', async () => {
    document.body.innerHTML = mark('header', picture(NEW));
    answers({ website_header_logo_url: NEW });

    await refreshBrandLogos();

    expect(probes).toHaveLength(0);
    expect(sources()).toEqual([NEW]);
  });

  it('keeps the old logo when the new picture never arrives', async () => {
    document.body.innerHTML = mark('header', picture(OLD));
    answers({ website_header_logo_url: NEW });

    await refreshBrandLogos();

    expect(probes.map((probe) => probe.src)).toEqual([NEW]);
    expect(sources()).toEqual([OLD]);
  });

  it('swaps the stand-in wordmark of a build that reached no logo', async () => {
    document.body.innerHTML =
      mark('header', '<span class="duncit-wordmark" data-name="Acme" data-height="40">duncit</span>') +
      mark('header', '<span class="duncit-wordmark">duncit</span>');
    answers({ website_header_logo_url: NEW });

    await refreshBrandLogos();
    arrive();

    const drawn = [...document.querySelectorAll('img')];
    expect(document.querySelector('.duncit-wordmark')).toBeNull();
    expect(drawn.map((img) => [img.alt, img.style.height, img.style.width])).toEqual([
      ['Acme', '40px', 'auto'],
      ['Duncit', '56px', 'auto'],
    ]);
  });

  it("redraws the site's own picture and leaves an occasion's logo alone", async () => {
    document.body.innerHTML = mark('header', `<img class="wx-logo" src="/diwali.png">${picture(OLD)}`);
    answers({ website_header_logo_url: NEW });

    await refreshBrandLogos();
    arrive();

    expect(sources()).toEqual(['/diwali.png', NEW]);
  });

  it('leaves a mark that draws neither a picture nor a wordmark', async () => {
    document.body.innerHTML = mark('header', 'duncit');
    answers({ website_header_logo_url: NEW });

    await refreshBrandLogos();

    expect(probes).toHaveLength(0);
  });

  it('gives a PDF the current logo too', async () => {
    document.body.innerHTML = `${mark('header', picture(NEW))}<section data-print-logo="${OLD}"></section>`;
    answers({ website_header_logo_url: NEW });

    await refreshBrandLogos();

    expect(document.querySelector('section')?.dataset.printLogo).toBe(NEW);
  });

  it('changes nothing when no logo is uploaded', async () => {
    document.body.innerHTML = `${mark('header', picture(OLD))}<section data-print-logo="${OLD}"></section>`;
    answers({ website_header_logo_url: '', website_footer_logo_url: null });

    await refreshBrandLogos();

    expect(probes).toHaveLength(0);
    expect(document.querySelector('section')?.dataset.printLogo).toBe(OLD);
  });

  it('changes nothing when the answer holds no branding', async () => {
    document.body.innerHTML = mark('header', picture(OLD));
    fetchMock.mockResolvedValue({ json: async () => ({ errors: [{ message: 'nope' }] }) });

    await refreshBrandLogos();

    expect(probes).toHaveLength(0);
    expect(sources()).toEqual([OLD]);
  });

  it('keeps the built logo and says why when the API cannot be reached', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    document.body.innerHTML = mark('header', picture(OLD));
    fetchMock.mockRejectedValue(new Error('offline'));

    await refreshBrandLogos();

    expect(sources()).toEqual([OLD]);
    expect(warn).toHaveBeenCalledWith('Could not read the current logo from Branding', expect.any(Error));
  });

  it('asks nothing on a page whose marks were given no API', async () => {
    document.body.innerHTML = `<a class="duncit-mark" data-brand-logo="header">${picture(OLD)}</a>`;

    await refreshBrandLogos();

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
