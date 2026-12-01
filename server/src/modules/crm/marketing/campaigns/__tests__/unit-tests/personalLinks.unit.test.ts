import { personalLinks } from '../../email/email.engine';
import { instrumentCampaignHtml } from '../../../tracking.service';

/** Every tracked address in a campaign carries whose copy it is. */

const CAMPAIGN = '6f1c2a3e-1111-4222-8333-944445555566';
const KEY = 'aaaabbbb-0000-4111-8222-ccccddddeeee';
const SERVER = 'https://server.duncit.com';

const body = (inner: string) => `<html><body>${inner}</body></html>`;
const tracked = (inner: string) => instrumentCampaignHtml(body(inner), CAMPAIGN, SERVER).html;

describe('personalLinks', () => {
  it('puts the key on every link, image and the pixel', () => {
    const html = personalLinks(
      tracked('<a href="https://duncit.com/pods">Pods</a><a href="https://m.duncit.com/unsubscribe">Stop</a><img src="https://cdn.duncit.com/a.png" />'),
      CAMPAIGN,
      KEY
    );
    expect(html).toContain(`href="${SERVER}/t/c/${CAMPAIGN}/0?r=${KEY}"`);
    expect(html).toContain(`href="${SERVER}/t/c/${CAMPAIGN}/1?r=${KEY}"`);
    expect(html).toContain(`src="${SERVER}/t/i/${CAMPAIGN}/0?r=${KEY}"`);
    expect(html).toContain(`src="${SERVER}/t/o/${CAMPAIGN}?r=${KEY}"`);
    // Nothing tracked was left anonymous.
    expect(html.match(/\/t\/[cio]\//g)).toHaveLength(4);
    expect(html.match(new RegExp(String.raw`\?r=${KEY}"`, 'g'))).toHaveLength(4);
  });

  it('reaches a link that appears twice, and a two-digit one', () => {
    const many = Array.from({ length: 11 }, (_v, i) => `<a href="https://duncit.com/${i}">x</a>`).join('');
    const html = personalLinks(tracked(`${many}<a href="https://duncit.com/10">again</a>`), CAMPAIGN, KEY);
    expect(html.split(`/t/c/${CAMPAIGN}/10?r=${KEY}"`)).toHaveLength(3);
  });

  it('leaves every other address, and another campaign’s, as it was', () => {
    const other = `<a href="${SERVER}/t/c/another-campaign/0">x</a><a href="mailto:a@b.co">Mail</a>`;
    expect(personalLinks(other, CAMPAIGN, KEY)).toBe(other);
  });

  it('gives each recipient their own copy of one message', () => {
    const shared = tracked('<a href="https://duncit.com/pods">Pods</a>');
    const first = personalLinks(shared, CAMPAIGN, 'key-one');
    const second = personalLinks(shared, CAMPAIGN, 'key-two');
    expect(first).not.toBe(second);
    expect(first).not.toContain('key-two');
    // The campaign's own HTML is untouched, so nobody inherits the key before them.
    expect(shared).not.toContain('?r=');
  });
});
