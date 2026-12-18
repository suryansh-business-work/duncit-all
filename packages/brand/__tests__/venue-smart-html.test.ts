import { describe, expect, it } from 'vitest';
import { VENUE_SMART_ATTR, VENUE_SMART_GROUP_ATTR, VENUE_SMART_SOON_ATTR, hasVenueSmartMarkers, venueSmartHtml } from '../src/venue-smart-html';

const on = (...keys: string[]) => keys.map((key) => ({ key, enabled: true }));

/** Venue Studio's "What you can do" list as the build writes it: its own feature, then every Venue Smart line. */
const APP_LIST = [
  '<ul data-app-slot="highlights" class="mt-3 flex flex-col gap-2">',
  '<li class="flex items-start gap-2.5">Publish your space</li>',
  '<li data-venue-smart="venue_smart_pos" class="flex"><i class="fa-solid fa-check" aria-hidden="true"></i>Take orders at the counter</li>',
  '<li data-venue-smart="venue_smart_table_qr" class="flex"><i class="fa-solid fa-check" aria-hidden="true"></i>A QR code on every table</li>',
  '</ul>',
].join('');

/** A block that exists only for the Venue Smart lines: a heading and its list. */
const GROUP_BLOCK = [
  '<section class="card">',
  '<h3>Venue Studio</h3>',
  '<div data-venue-smart-group class="mt-3"><h4>Venue Smart</h4><ul>',
  '<li data-venue-smart="venue_smart_footfall">Count visitors</li>',
  '<li data-venue-smart="venue_smart_table_monitoring">See busy tables</li>',
  '</ul></div>',
  '<a href="/apps/venue-studio">Get the app</a>',
  '</section>',
].join('');

describe('hasVenueSmartMarkers', () => {
  it('spots a line marker and a group marker, and nothing on a plain page', () => {
    expect(hasVenueSmartMarkers(APP_LIST)).toBe(true);
    expect(hasVenueSmartMarkers('<div data-venue-smart-group></div>')).toBe(true);
    expect(hasVenueSmartMarkers('<main><h1>About Duncit</h1></main>')).toBe(false);
  });

  it('names the attributes the build writes', () => {
    expect(VENUE_SMART_ATTR).toBe('data-venue-smart');
    expect(VENUE_SMART_GROUP_ATTR).toBe('data-venue-smart-group');
    expect(VENUE_SMART_SOON_ATTR).toBe('data-venue-smart-soon');
  });
});

describe('venueSmartHtml', () => {
  it('keeps the lines whose flag is on and drops the rest, leaving the other markup as it was', () => {
    const out = venueSmartHtml(APP_LIST, on('venue_smart_pos'));
    expect(out).toContain('Publish your space');
    expect(out).toContain('Take orders at the counter');
    expect(out).not.toContain('A QR code on every table');
    expect(out).toBe(APP_LIST.replace('<li data-venue-smart="venue_smart_table_qr" class="flex"><i class="fa-solid fa-check" aria-hidden="true"></i>A QR code on every table</li>', ''));
  });

  it('drops every line when every flag is off, keeping the app own features', () => {
    const out = venueSmartHtml(APP_LIST, [
      { key: 'venue_smart_pos', enabled: false },
      { key: 'venue_smart_table_qr', enabled: false },
    ]);
    expect(out).toBe('<ul data-app-slot="highlights" class="mt-3 flex flex-col gap-2"><li class="flex items-start gap-2.5">Publish your space</li></ul>');
  });

  it('treats a list that was never read as every flag off', () => {
    expect(venueSmartHtml(APP_LIST, null)).not.toContain(VENUE_SMART_ATTR);
  });

  it('treats a flag missing from the list as off', () => {
    expect(venueSmartHtml(APP_LIST, on('venue_smart_table_qr'))).not.toContain('Take orders at the counter');
  });

  it('drops a marker that names no Venue Smart flag, even when a flag of that name is on', () => {
    const html = '<ul><li data-venue-smart="is_product_visible">Shop</li><li data-venue-smart="">Blank</li><li>Kept</li></ul>';
    expect(venueSmartHtml(html, on('is_product_visible'))).toBe('<ul><li>Kept</li></ul>');
  });

  it('drops a group heading once none of its lines is left', () => {
    expect(venueSmartHtml(GROUP_BLOCK, [])).toBe('<section class="card"><h3>Venue Studio</h3><a href="/apps/venue-studio">Get the app</a></section>');
  });

  it('keeps the group and its heading while one of its lines is on', () => {
    const out = venueSmartHtml(GROUP_BLOCK, on('venue_smart_table_monitoring'));
    expect(out).toContain('<h4>Venue Smart</h4>');
    expect(out).toContain('See busy tables');
    expect(out).not.toContain('Count visitors');
  });

  it('drops a line marked inside a kept line, and the whole line with its nested markers when it is off', () => {
    const html = '<div data-venue-smart="venue_smart_pos">Counter<div data-venue-smart="venue_smart_pos_upi">UPI</div><div>Cash</div></div><p>After</p>';
    expect(venueSmartHtml(html, on('venue_smart_pos'))).toBe('<div data-venue-smart="venue_smart_pos">Counter<div>Cash</div></div><p>After</p>');
    expect(venueSmartHtml(html, on('venue_smart_pos_upi'))).toBe('<p>After</p>');
  });

  it('drops an outer group whose only content was an inner group left empty', () => {
    const html = '<div data-venue-smart-group=""><h3>Smart</h3><div data-venue-smart-group><ul><li data-venue-smart="venue_smart_reports">Reports</li></ul></div></div><footer>End</footer>';
    expect(venueSmartHtml(html, [])).toBe('<footer>End</footer>');
  });

  it('finds the matching closing tag past nested elements of the same name, a self-closed one and a quoted >', () => {
    const html = '<div data-venue-smart="venue_smart_devices" class="[&>p]:mt-2"><div><div/>Phones</div>Devices</div><div>Next</div>';
    expect(venueSmartHtml(html, [])).toBe('<div>Next</div>');
  });

  it('drops a self-closed marked element on its own', () => {
    expect(venueSmartHtml('<p>A<img data-venue-smart="venue_smart_phone_cameras" src="/cam.png"/>B</p>', [])).toBe('<p>AB</p>');
  });

  it('leaves a marked element without its closing tag as it is', () => {
    const html = '<ul><li data-venue-smart="venue_smart_pos">Counter</ul>';
    expect(venueSmartHtml(html, [])).toBe(html);
  });

  it('shows "Coming soon" only while the feature is off, and never hides the feature itself', () => {
    const row = '<th>Counter <span data-venue-smart-soon="venue_smart_pos">Coming soon</span></th>';
    expect(venueSmartHtml(row, [])).toBe(row);
    expect(venueSmartHtml(row, null)).toBe(row);
    expect(venueSmartHtml(row, on('venue_smart_pos_upi'))).toBe(row);
    expect(venueSmartHtml(row, on('venue_smart_pos'))).toBe('<th>Counter </th>');
  });

  it('keeps a "Coming soon" mark that names no Venue Smart flag, even when a flag of that name is on', () => {
    const html = '<p>Shop <span data-venue-smart-soon="is_product_visible">Coming soon</span></p>';
    expect(venueSmartHtml(html, on('is_product_visible'))).toBe(html);
  });

  it('returns a page without markers unchanged', () => {
    const html = '<main><h1>Venues</h1><p>data-venue in text</p></main>';
    expect(venueSmartHtml(html, on('venue_smart_pos'))).toBe(html);
  });
});
