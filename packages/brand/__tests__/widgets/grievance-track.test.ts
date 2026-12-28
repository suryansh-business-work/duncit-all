// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { mount } from '../../src/widgets/grievance-track';
import { flush, stubFetch, stubFetchReject } from './helpers';

const COPY = {
  raisedOn: '{number} · raised on {date}',
  decideBy: 'Answer by {date}.',
  notFound: 'No match',
  failed: 'Try again',
  statuses: { RECEIVED: 'Received', IN_REVIEW: 'Looking', RESOLVED: 'Resolved', REJECTED: 'Not upheld' },
};
const GRIEVANCE = {
  grievance_no: 'GRV-1',
  subject: 'Refund',
  status: 'RECEIVED',
  resolution: '',
  created_at: '2026-12-05T06:00:00.000Z',
  redress_due_at: '2026-12-20T06:00:00.000Z',
};

function build(inner = '<button>Check</button><p data-form-error class="hidden"></p>'): HTMLFormElement {
  document.body.innerHTML = `
    <form id="f" data-graphql-url="https://api.test/gql" data-copy='${JSON.stringify(COPY)}'>
      <input name="grievance_no" value=" GRV-1 "/><input name="email" value="a@b.co"/>
      ${inner}
      <div data-track-result class="hidden">
        <p data-track="status"></p><p data-track="subject"></p><p data-track="raised"></p><p data-track="answer"></p>
        <p data-track="other"></p><p data-track></p>
      </div>
    </form>`;
  return document.getElementById('f') as HTMLFormElement;
}
const ask = async (form: HTMLFormElement) => {
  form.dispatchEvent(new Event('submit', { cancelable: true }));
  await flush();
};
const said = (form: HTMLFormElement, slot: string) => form.querySelector(`[data-track="${slot}"]`)?.textContent;
const panelHidden = (form: HTMLFormElement) => form.querySelector('[data-track-result]')?.classList.contains('hidden');
const error = (form: HTMLFormElement) => form.querySelector('[data-form-error]')?.textContent;

afterEach(() => vi.unstubAllGlobals());

describe('grievance-track mount', () => {
  it('shows an open grievance with the day it will be answered by', async () => {
    const form = build();
    const fetchMock = stubFetch({ data: { trackGrievance: GRIEVANCE } });
    mount(form);
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(form.querySelector('button')?.disabled).toBe(true);
    await flush();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).variables).toEqual({ grievance_no: 'GRV-1', email: 'a@b.co' });
    expect(said(form, 'status')).toBe('Received');
    expect(said(form, 'subject')).toBe('Refund');
    expect(said(form, 'raised')).toBe('GRV-1 · raised on Dec 05, 2026');
    expect(said(form, 'answer')).toBe('Answer by Dec 20, 2026.');
    expect(said(form, 'other')).toBe('');
    expect(panelHidden(form)).toBe(false);
    expect(form.querySelector('button')?.disabled).toBe(false);
  });

  it('shows the answer once it is decided', async () => {
    const form = build();
    stubFetch({ data: { trackGrievance: { ...GRIEVANCE, status: 'RESOLVED', resolution: 'Refunded in full' } } });
    mount(form);
    await ask(form);
    expect(said(form, 'status')).toBe('Resolved');
    expect(said(form, 'answer')).toBe('Refunded in full');
  });

  it('says when nothing matches, and hides an earlier result', async () => {
    const form = build();
    stubFetch({ data: { trackGrievance: GRIEVANCE } });
    mount(form);
    await ask(form);
    stubFetch({ data: { trackGrievance: null } });
    await ask(form);
    expect(error(form)).toBe('No match');
    expect(panelHidden(form)).toBe(true);
  });

  it("passes on the server's own message, and has one of its own when there is no answer", async () => {
    const form = build();
    form.removeAttribute('data-graphql-url');
    stubFetch({ errors: [{ message: 'Too many tries' }] });
    mount(form);
    await ask(form);
    expect(error(form)).toBe('Too many tries');

    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    stubFetchReject();
    await ask(form);
    expect(error(form)).toBe('Try again');
    expect(logged).toHaveBeenCalledWith('grievance tracking failed', expect.anything());
    logged.mockRestore();
  });

  it('works without a button, and leaves alone markup it cannot use', async () => {
    const bare = build('');
    stubFetch({ data: { trackGrievance: GRIEVANCE } });
    mount(bare);
    await ask(bare);
    expect(said(bare, 'subject')).toBe('Refund');

    const fetchMock = stubFetch({});
    const noPanel = build();
    noPanel.querySelector('[data-track-result]')?.remove();
    mount(noPanel);
    noPanel.dispatchEvent(new Event('submit', { cancelable: true }));
    const div = document.createElement('div');
    div.innerHTML = '<p data-track-result></p>';
    mount(div);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
