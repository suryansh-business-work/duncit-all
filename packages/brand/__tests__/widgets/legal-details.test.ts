// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { mount } from '../../src/widgets/legal-details';
import { flush, stubFetch, stubFetchReject } from './helpers';

function build(record = 'legalInfo'): HTMLElement {
  document.body.innerHTML = `
    <section id="r" data-graphql-url="https://api.test/gql" data-record="${record}">
      <p data-legal-empty hidden>Soon</p>
      <div data-legal-field="legal_name"><dd>Built name</dd></div>
      <div data-legal-field="gstin" hidden><dd></dd></div>
      <div data-legal-field=""></div>
    </section>`;
  return document.getElementById('r') as HTMLElement;
}
const row = (root: HTMLElement, field: string) => root.querySelector<HTMLElement>(`[data-legal-field="${field}"]`) as HTMLElement;
const empty = (root: HTMLElement) => root.querySelector<HTMLElement>('[data-legal-empty]') as HTMLElement;

afterEach(() => vi.unstubAllGlobals());

describe('legal-details mount', () => {
  it('replaces what the page was built with by the record as it is now', async () => {
    const root = build();
    const fetchMock = stubFetch({ data: { legalInfo: { legal_name: ' New name ', gstin: '09ABCDE1234F1Z5' } } });
    mount(root);
    mount(root);
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).query).toContain('legalInfo');
    expect(row(root, 'legal_name').textContent).toBe('New name');
    expect(row(root, 'gstin').hidden).toBe(false);
    expect(empty(root).hidden).toBe(true);
  });

  it('hides a field that was cleared and says so when nothing is left', async () => {
    const root = build('grievanceOfficer');
    const fetchMock = stubFetch({ data: { grievanceOfficer: { legal_name: null, gstin: '' } } });
    mount(root);
    await flush();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).query).toContain('grievanceOfficer');
    expect(row(root, 'legal_name').hidden).toBe(true);
    expect(empty(root).hidden).toBe(false);
  });

  it('works without a line for the empty state', async () => {
    const root = build();
    empty(root).remove();
    stubFetch({ data: { legalInfo: { legal_name: 'Name' } } });
    mount(root);
    await flush();
    expect(row(root, 'legal_name').textContent).toBe('Name');
  });

  it('keeps the built details when the record cannot be read', async () => {
    const root = build();
    root.removeAttribute('data-graphql-url');
    stubFetch({ errors: [{ message: 'no' }] });
    mount(root);
    await flush();
    expect(row(root, 'legal_name').textContent).toBe('Built name');

    const failed = build();
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    stubFetchReject();
    mount(failed);
    await flush();
    expect(row(failed, 'legal_name').textContent).toBe('Built name');
    expect(logged).toHaveBeenCalledWith('cms widget failed', expect.objectContaining({ widget: 'legal-details' }));
    logged.mockRestore();
  });

  it('asks for nothing when the record is not one it knows', () => {
    const fetchMock = stubFetch({});
    mount(build('payments'));
    const nameless = build();
    delete nameless.dataset.record;
    mount(nameless);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
