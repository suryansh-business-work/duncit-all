/**
 * The logo Branding holds now, on a page that may have been built with an older one.
 *
 * A static site bakes the logo in at build time. Without this, changing it in
 * Admin → Branding showed nothing until the site was deployed again. So every
 * page asks once as it opens, and redraws the marks whose picture has changed.
 */
const QUERY = 'query WebsiteBrandingMark { branding { website_header_logo_url website_footer_logo_url } }';

interface LogoBranding {
  website_header_logo_url?: string | null;
  website_footer_logo_url?: string | null;
}

/** The footer prefers its own logo, then the header's — the rule FooterLogo applies at build time. */
function urlFor(logos: LogoBranding, variant: string | undefined): string {
  const header = logos.website_header_logo_url ?? '';
  return variant === 'footer' ? logos.website_footer_logo_url || header : header;
}

/** Draws only once the new picture has arrived: a link that does not load leaves the old logo standing. */
function whenLoaded(url: string, draw: () => void): void {
  const probe = new Image();
  probe.addEventListener('load', draw, { once: true });
  probe.src = url;
}

/** The stand-in wordmark of a build that reached no logo, swapped for the picture. */
function replaceStandIn(standIn: HTMLElement, url: string): void {
  const picture = document.createElement('img');
  picture.src = url;
  picture.alt = standIn.dataset.name ?? 'Duncit';
  picture.style.height = `${standIn.dataset.height ?? 56}px`;
  picture.style.width = 'auto';
  standIn.replaceWith(picture);
}

function redraw(mark: HTMLElement, url: string): void {
  // An occasion's logo stands beside the site's own (`.wx-logo`); only the site's own is redrawn.
  const own = mark.querySelector<HTMLImageElement>(':scope > img:not(.wx-logo)');
  if (own) {
    if (own.getAttribute('src') !== url) whenLoaded(url, () => own.setAttribute('src', url));
    return;
  }
  const standIn = mark.querySelector<HTMLElement>(':scope > .duncit-wordmark');
  if (standIn) whenLoaded(url, () => replaceStandIn(standIn, url));
}

async function fetchLogos(endpoint: string): Promise<LogoBranding | null> {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: QUERY }),
  });
  const json = await response.json();
  return json?.data?.branding ?? null;
}

/** Brings every website mark on the page, and the logo a PDF would print, up to date. */
export async function refreshBrandLogos(): Promise<void> {
  const marks = [...document.querySelectorAll<HTMLElement>('[data-brand-logo][data-graphql]')];
  const endpoint = marks[0]?.dataset.graphql;
  if (!endpoint) return;
  try {
    const logos = await fetchLogos(endpoint);
    if (!logos) return;
    for (const mark of marks) {
      const url = urlFor(logos, mark.dataset.brandLogo);
      if (url) redraw(mark, url);
    }
    const header = logos.website_header_logo_url;
    if (!header) return;
    for (const printed of document.querySelectorAll<HTMLElement>('[data-print-logo]')) printed.dataset.printLogo = header;
  } catch (error) {
    // What the build drew stays on screen, which is still a Duncit logo.
    console.warn('Could not read the current logo from Branding', error);
  }
}
